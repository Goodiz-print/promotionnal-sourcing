import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import logger from '@adonisjs/core/services/logger'
import TaskEventPublisher from '#services/realtime/task_event_publisher'
import { BackgroundTaskNotFoundException } from '#exceptions/background_task_errors'
import {
  taskDoneVisibleSince,
  taskOutcome,
  toBackgroundTaskRow,
  truncateTaskError,
} from '#shared/helpers/background_task'
import {
  ACTIVE_BACKGROUND_TASK_STATUSES,
  type BackgroundTaskCounterDbRow,
  type BackgroundTaskDbRow,
  type BackgroundTaskEventDbRow,
  type BackgroundTaskProgressInput,
  type BackgroundTaskRow,
  type BackgroundTaskActor,
  type BackgroundTaskRequest,
  type BackgroundTaskStartInput,
} from '#shared/types/background_task'

const TABLE = 'background_tasks'

/** Colonnes renvoyées après une écriture : de quoi diffuser l'événement. */
const EVENT_COLUMNS = ['id', 'user_id', 'status', 'processed', 'total', 'failed_count']

const ROW_COLUMNS = [
  'id',
  'user_id',
  'kind',
  'status',
  'params',
  'total',
  'processed',
  'failed_count',
  'enqueue_done',
  'error',
  'started_at',
  'finished_at',
  'dismissed_at',
  'created_at',
]

/**
 * Registre des tâches de fond du back-office (bandeau des tâches en cours) :
 * création à la demande, avancement et clôture depuis les jobs, lecture pour
 * l'auteur. Écritures en `db`, sans modèle Lucid : les jobs qui l'injectent sont
 * chargés au boot de la queue (cf. CLAUDE.md). Chaque changement est diffusé à
 * l'auteur par `TaskEventPublisher`. Seules les tâches actives changent d'état :
 * une tâche close ne se rouvre pas (rejeu d'un job sans effet).
 */
@inject()
export default class BackgroundTaskService {
  constructor(private events: TaskEventPublisher) {}

  /**
   * Enregistre une demande. À appeler dans la transaction qui la crée (`client`) :
   * la tâche n'existe que si la demande existe. Rien n'est diffusé : l'auteur
   * recharge la page à la redirection.
   */
  async start(
    { userId, kind, params = {} }: BackgroundTaskStartInput,
    client?: TransactionClientContract
  ): Promise<number> {
    const now = new Date()
    const [row] = await (client ?? db)
      .table(TABLE)
      .insert({
        user_id: userId,
        kind,
        status: 'pending',
        params: JSON.stringify(params),
        created_at: now,
        updated_at: now,
      })
      .returning('id')
    return row.id as number
  }

  /**
   * `start` pour l'auteur d'une action admin ; sans auteur (commande ace,
   * traitement automatique), aucune tâche n'est créée et renvoie `null`.
   */
  async startForActor(
    actor: BackgroundTaskActor | null,
    { kind, params }: BackgroundTaskRequest,
    client?: TransactionClientContract
  ): Promise<number | null> {
    if (!actor) return null
    return this.start({ userId: actor.id, kind, params }, client)
  }

  /** La queue a pris la tâche en charge. */
  async markRunning(id: number): Promise<void> {
    await this.write(id, { status: 'running', started_at: db.raw('coalesce(started_at, now())') })
  }

  /** Avancement connu (nombre traité, total). */
  async progress(id: number, input: BackgroundTaskProgressInput): Promise<void> {
    const changes: Record<string, unknown> = {}
    if (input.processed !== undefined) changes.processed = input.processed
    if (input.total !== undefined) changes.total = input.total
    if (Object.keys(changes).length === 0) return
    await this.write(id, changes)
  }

  async succeed(id: number): Promise<void> {
    await this.write(id, { status: 'succeeded', finished_at: new Date() })
  }

  async fail(id: number, error: string): Promise<void> {
    await this.write(id, {
      status: 'failed',
      error: truncateTaskError(error),
      finished_at: new Date(),
    })
  }

  /**
   * Fin de mise en file d'une tâche à éléments : le total est désormais sûr. Clôt
   * la tâche si tout est déjà traité (ou s'il n'y avait rien à faire).
   */
  async setTotal(id: number, total: number): Promise<void> {
    const row = await this.write(id, {
      total,
      enqueue_done: true,
      status: 'running',
      started_at: db.raw('coalesce(started_at, now())'),
    })
    if (row) await this.settle(row)
  }

  /**
   * Un élément d'une tâche à éléments est traité (`failed` : en échec définitif).
   * Incrément atomique : plusieurs workers avancent la même tâche sans se gêner.
   */
  async incrementProcessed(
    id: number,
    { failed = false }: { failed?: boolean } = {}
  ): Promise<void> {
    const column = failed ? 'failed_count' : 'processed'
    const row = await this.write(id, { [column]: db.raw('?? + 1', [column]) })
    if (row) await this.settle(row)
  }

  /** Tâches que le bandeau montre à cet utilisateur, les plus récentes d'abord. */
  async visibleFor(userId: number, now: Date = new Date()): Promise<BackgroundTaskRow[]> {
    const rows: BackgroundTaskDbRow[] = await db
      .from(TABLE)
      .select(...ROW_COLUMNS)
      .where('user_id', userId)
      .where((query) =>
        query
          .whereIn('status', [...ACTIVE_BACKGROUND_TASK_STATUSES])
          .orWhere((failed) => failed.where('status', 'failed').whereNull('dismissed_at'))
          .orWhere((done) =>
            done.where('status', 'succeeded').where('finished_at', '>', taskDoneVisibleSince(now))
          )
      )
      .orderBy('created_at', 'desc')
      .orderBy('id', 'desc')
    return rows.map(toBackgroundTaskRow)
  }

  /** Ferme un échec dans le bandeau. Tâche d'un autre utilisateur : 404. */
  async dismiss(userId: number, id: number): Promise<void> {
    const task = await db.from(TABLE).where({ id, user_id: userId }).select('status').first()
    if (!task) throw new BackgroundTaskNotFoundException()
    if (task.status !== 'failed') return
    await db
      .from(TABLE)
      .where('id', id)
      .whereNull('dismissed_at')
      .update({ dismissed_at: new Date(), updated_at: new Date() })
  }

  /** Clôt une tâche à éléments quand ses compteurs le disent. */
  private async settle(row: BackgroundTaskCounterDbRow): Promise<void> {
    const outcome = taskOutcome({
      total: row.total,
      processed: row.processed,
      failedCount: row.failed_count,
      enqueueDone: row.enqueue_done,
    })
    if (outcome === 'running') return
    if (outcome === 'succeeded') return this.succeed(row.id)
    return this.fail(row.id, 'All items failed')
  }

  /** Écrit sur une tâche active puis diffuse son nouvel état ; `null` si elle est close. */
  private async write(
    id: number,
    changes: Record<string, unknown>
  ): Promise<BackgroundTaskCounterDbRow | null> {
    const [row]: BackgroundTaskCounterDbRow[] = await db
      .from(TABLE)
      .where('id', id)
      .whereIn('status', [...ACTIVE_BACKGROUND_TASK_STATUSES])
      .update({ ...changes, updated_at: new Date() })
      .returning([...EVENT_COLUMNS, 'enqueue_done'])
    if (!row) return null
    this.publish(row)
    return row
  }

  /** Diffusion au mieux : un échec du temps réel ne casse jamais le traitement. */
  private publish(row: BackgroundTaskEventDbRow): void {
    try {
      this.events.publish(row.user_id, {
        type: 'task.updated',
        taskId: row.id,
        status: row.status,
        processed: row.processed,
        total: row.total,
        failedCount: row.failed_count,
      })
    } catch (error) {
      logger.warn({ err: error, taskId: row.id }, 'background task event not published')
    }
  }
}
