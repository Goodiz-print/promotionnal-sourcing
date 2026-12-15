import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import logger from '@adonisjs/core/services/logger'
import SendAnnouncementJob from '#jobs/send_announcement_job'
import AdminAuditService from '#services/admin_audit_service'
import BackgroundTaskService from '#services/background_task_service'
import AnnouncementDispatcher from '#services/announcement_dispatcher'
import { AdminOrganizationNotFoundException } from '#exceptions/admin_errors'
import {
  parseAnnouncementTranslations,
  pickAnnouncementContent,
} from '#shared/helpers/announcement'
import type { AdminActionContext } from '#shared/types/admin_audit'
import {
  ANNOUNCEMENT_DUPLICATE_WINDOW_SECONDS,
  ANNOUNCEMENT_STALE_QUEUED_MINUTES,
  type AdminAnnouncementDbRow,
  type AdminAnnouncementRow,
  type AnnouncementAudience,
  type AnnouncementTranslations,
  type CreateAnnouncementInput,
} from '#shared/types/announcement'
import { DEFAULT_LOCALE, type Locale } from '#shared/types/i18n'
import type { Paginated } from '#shared/types/pagination'

const iso = (value: Date | string): string => new Date(value).toISOString()

/**
 * Annonces plateforme vues du back-office (#169) : création (tracée dans l'audit
 * dans la même transaction), historique avec taux de lecture. La distribution
 * elle-même est asynchrone (`SendAnnouncementJob`).
 */
@inject()
export default class AdminAnnouncementService {
  constructor(
    private audit: AdminAuditService,
    private dispatcher: AnnouncementDispatcher,
    private tasks: BackgroundTaskService
  ) {}

  async list(options: {
    page: number
    perPage: number
    locale: Locale
  }): Promise<Paginated<AdminAnnouncementRow>> {
    const paginator = await db
      .from('announcements as a')
      .leftJoin('organizations as o', 'o.id', 'a.organization_id')
      .leftJoin('users as u', 'u.id', 'a.created_by_user_id')
      .select(
        'a.id',
        'a.audience',
        'a.organization_id',
        'o.name as organization_name',
        'a.send_in_app',
        'a.send_email',
        'a.translations',
        'a.status',
        'a.recipients_count',
        'a.error',
        'u.email as creator_email',
        'a.created_at',
        'a.sent_at',
        db.raw(
          '(select count(*) from notifications n where n.announcement_id = a.id and n.read_at is not null) as read_count'
        )
      )
      .orderBy('a.created_at', 'desc')
      .orderBy('a.id', 'desc')
      .paginate(options.page, options.perPage)

    const { data, meta } = paginator.toJSON()
    return {
      data: data.map((row: AdminAnnouncementDbRow) => this.present(row, options.locale)),
      meta: {
        total: meta.total,
        perPage: meta.perPage,
        currentPage: meta.currentPage,
        lastPage: meta.lastPage,
      },
    }
  }

  /** Utilisateurs actifs de chaque segment général, pour confirmer l'envoi en connaissance de cause. */
  async audienceSizes(): Promise<Record<Exclude<AnnouncementAudience, 'organization'>, number>> {
    const [all, buyers, suppliers, agencies] = await Promise.all([
      this.dispatcher.countAudience('all', null),
      this.dispatcher.countAudience('buyers', null),
      this.dispatcher.countAudience('suppliers', null),
      this.dispatcher.countAudience('agencies', null),
    ])
    return { all, buyers, suppliers, agencies }
  }

  /**
   * Enregistre l'annonce et l'entrée d'audit dans une transaction, puis met la
   * distribution en queue. Renvoie l'identifiant de l'annonce.
   */
  async create(input: CreateAnnouncementInput, context: AdminActionContext): Promise<number> {
    const outcome = await db.transaction(async (trx) => {
      if (input.audience === 'organization') {
        const organization = await trx
          .from('organizations')
          .where('id', input.organizationId ?? 0)
          .select('id')
          .first()
        if (!organization) throw new AdminOrganizationNotFoundException()
      }

      const duplicate = await this.findDuplicate(trx, input, context)
      if (duplicate) return { announcementId: duplicate, created: false, taskId: null }

      const now = new Date()
      const [{ id }] = await trx
        .table('announcements')
        .insert({
          created_by_user_id: context.actor?.id ?? null,
          audience: input.audience,
          organization_id: input.audience === 'organization' ? input.organizationId : null,
          send_in_app: input.sendInApp,
          send_email: input.sendEmail,
          translations: JSON.stringify(input.translations),
          status: 'queued',
          created_at: now,
          updated_at: now,
        })
        .returning('id')

      await this.audit.record(
        {
          action: 'announcement.created',
          targetType: 'announcement',
          targetId: id,
          changes: {
            after: {
              audience: input.audience,
              organizationId: input.audience === 'organization' ? input.organizationId : null,
              sendInApp: input.sendInApp,
              sendEmail: input.sendEmail,
              locales: Object.keys(input.translations).join(','),
            },
          },
        },
        { ...context, client: trx }
      )

      const taskId = await this.startTask(context, { id, translations: input.translations }, trx)
      return { announcementId: id as number, created: true, taskId }
    })

    if (outcome.created) await this.enqueue(outcome.announcementId, outcome.taskId ?? undefined)
    return outcome.announcementId
  }

  /**
   * Relance une annonce échouée, ou restée en attente (mise en queue perdue).
   * Sans effet sur une annonce déjà envoyée ou en cours. Renvoie `false` si elle
   * n'est pas relançable.
   */
  async retry(announcementId: number, context: AdminActionContext): Promise<boolean> {
    const staleBefore = new Date(Date.now() - ANNOUNCEMENT_STALE_QUEUED_MINUTES * 60_000)
    const outcome = await db.transaction(async (trx) => {
      const [retried] = await trx
        .from('announcements')
        .where('id', announcementId)
        .where((q) =>
          q
            .where('status', 'failed')
            .orWhere((stale) =>
              stale.where('status', 'queued').where('created_at', '<', staleBefore)
            )
        )
        .update({ status: 'queued', error: null, updated_at: new Date() })
        .returning(['id', 'translations'])
      if (!retried) return null

      await this.audit.record(
        { action: 'announcement.retried', targetType: 'announcement', targetId: announcementId },
        { ...context, client: trx }
      )
      return { taskId: await this.startTask(context, retried, trx) }
    })

    if (outcome !== null) await this.enqueue(announcementId, outcome.taskId ?? undefined)
    return outcome !== null
  }

  /** Double clic ou POST rejoué : le même envoi du même auteur n'est créé qu'une fois. */
  private async findDuplicate(
    trx: TransactionClientContract,
    input: CreateAnnouncementInput,
    context: AdminActionContext
  ): Promise<number | null> {
    const duplicate = await trx
      .from('announcements')
      .where('created_by_user_id', context.actor?.id ?? 0)
      .where('audience', input.audience)
      .where('send_in_app', input.sendInApp)
      .where('send_email', input.sendEmail)
      .whereRaw('translations = ?::jsonb', [JSON.stringify(input.translations)])
      .whereRaw(`created_at > now() - make_interval(secs => ?)`, [
        ANNOUNCEMENT_DUPLICATE_WINDOW_SECONDS,
      ])
      .if(input.audience === 'organization', (q) =>
        q.where('organization_id', input.organizationId ?? 0)
      )
      .select('id')
      .first()
    return duplicate ? (duplicate.id as number) : null
  }

  /** Tâche de fond de l'auteur, libellée par le titre de l'annonce. */
  private async startTask(
    context: AdminActionContext,
    announcement: { id: number; translations: AnnouncementTranslations | string },
    trx: TransactionClientContract
  ): Promise<number | null> {
    const translations = parseAnnouncementTranslations(announcement.translations)
    const title = pickAnnouncementContent(translations, DEFAULT_LOCALE).title || null
    return this.tasks.startForActor(
      context.actor,
      { kind: 'announcement', params: { announcementId: announcement.id, title } },
      trx
    )
  }

  /** Met la distribution en queue ; si la queue est indisponible, l'échec reste visible et relançable. */
  private async enqueue(announcementId: number, taskId?: number): Promise<void> {
    try {
      await SendAnnouncementJob.dispatch({ announcementId, taskId })
    } catch (error) {
      logger.error({ err: error, announcementId, taskId }, 'failed to queue announcement')
      await this.dispatcher.markFailed(announcementId, error as Error)
      if (taskId) await this.tasks.fail(taskId, 'Queue unavailable')
      throw error
    }
  }

  private present(row: AdminAnnouncementDbRow, locale: Locale): AdminAnnouncementRow {
    const translations = parseAnnouncementTranslations(row.translations)
    const createdAt = new Date(row.created_at)
    const staleBefore = Date.now() - ANNOUNCEMENT_STALE_QUEUED_MINUTES * 60_000

    return {
      id: row.id,
      title: pickAnnouncementContent(translations, locale).title,
      audience: row.audience,
      organization:
        row.organization_id !== null && row.organization_name !== null
          ? { id: row.organization_id, name: row.organization_name }
          : null,
      sendInApp: row.send_in_app,
      sendEmail: row.send_email,
      status: row.status,
      recipients: Number(row.recipients_count),
      read: Number(row.read_count),
      error: row.error,
      retryable:
        row.status === 'failed' || (row.status === 'queued' && createdAt.getTime() < staleBefore),
      createdBy: row.creator_email,
      createdAt: iso(row.created_at),
      sentAt: row.sent_at ? iso(row.sent_at) : null,
    }
  }
}
