import { inject } from '@adonisjs/core'
import Notification from '#models/notification'
import Organization from '#models/organization'
import OrganizationUser from '#models/organization_user'
import User from '#models/user'
import NotificationService from '#services/notification_service'
import ProductQualityService from '#services/product_quality_service'
import {
  PRODUCT_QUALITY_ALERT_FILTERS,
  PRODUCT_QUALITY_ALERT_ROLES,
  type AlertableOrganization,
  type ProductQualityAlertResult,
  type ProductQualityCounts,
  type ProductQualityNotificationData,
} from '#shared/types/product_quality'
import type { NotificationType } from '#shared/types/notification'

/** Types d'organisation qui publient des produits. */
const SUPPLIER_ORGANIZATION_TYPES = ['supplier', 'both'] as const

/**
 * Alerte périodique (cf. `NotifyProductQualityJob`) : prévient les owners et
 * admins de chaque organisation fournisseur ayant des produits publiés sans
 * image ou sans texte fr/en, et les administrateurs plateforme des totaux.
 * Les autres familles (caractéristiques obligatoires, origine) ne déclenchent
 * pas de notification : `total` ne compte que `PRODUCT_QUALITY_ALERT_FILTERS`.
 * Un destinataire qui n'a pas encore lu l'alerte précédente n'en reçoit pas de
 * nouvelle : la cloche ne s'empile pas d'une semaine sur l'autre.
 */
@inject()
export default class ProductQualityAlertService {
  constructor(
    private quality: ProductQualityService,
    private notifications: NotificationService
  ) {}

  async notifyAll(): Promise<ProductQualityAlertResult> {
    const organizations = await this.alertableOrganizations()
    const recipients = await this.alertRecipients(organizations.map((row) => row.organizationId))

    // Séquentiel (chaîne de promesses) : une organisation à la fois, pour ne pas
    // lancer une rafale de requêtes simultanées sur un gros catalogue.
    const members = await organizations.reduce<Promise<number[]>>(
      async (previous, organization) => {
        const done = await previous
        const userIds = recipients.get(organization.organizationId) ?? []
        return [...done, await this.notifyOrganization(organization, userIds)]
      },
      Promise.resolve([])
    )
    const admins = await this.notifyPlatformAdmins(
      await this.quality.countsForPlatform(PRODUCT_QUALITY_ALERT_FILTERS)
    )

    return {
      organizations: members.filter((count) => count > 0).length,
      members: members.reduce((sum, count) => sum + count, 0),
      admins,
    }
  }

  /** Compteurs et nom des organisations fournisseurs vivantes (non archivées). */
  private async alertableOrganizations(): Promise<AlertableOrganization[]> {
    const counts = await this.quality.countsByOrganization(PRODUCT_QUALITY_ALERT_FILTERS)
    if (counts.length === 0) return []

    const alive = await Organization.query()
      .whereIn(
        'id',
        counts.map((row) => row.organizationId)
      )
      .whereIn('organizationType', [...SUPPLIER_ORGANIZATION_TYPES])
      .whereNull('archivedAt')
      .select('id', 'name')
    const names = new Map(alive.map((organization) => [organization.id, organization.name]))
    return counts.flatMap((row) => {
      const organizationName = names.get(row.organizationId)
      return organizationName === undefined ? [] : [{ ...row, organizationName }]
    })
  }

  /** Owners et admins de chaque organisation, en une seule requête. */
  private async alertRecipients(organizationIds: number[]): Promise<Map<number, number[]>> {
    if (organizationIds.length === 0) return new Map()
    const memberships = await OrganizationUser.query()
      .whereIn('organizationId', organizationIds)
      .whereHas('role', (role) => role.whereIn('slug', [...PRODUCT_QUALITY_ALERT_ROLES]))
      .select('organizationId', 'userId')
    const grouped = Map.groupBy(memberships, (membership) => membership.organizationId)
    return new Map(
      [...grouped].map(([organizationId, rows]) => [organizationId, rows.map((row) => row.userId)])
    )
  }

  private async notifyOrganization(
    organization: AlertableOrganization,
    userIds: number[]
  ): Promise<number> {
    const pending = await this.withUnreadAlert(
      userIds,
      'product.quality_missing',
      organization.organizationId
    )
    return this.notifyUsers(
      userIds.filter((userId) => !pending.has(userId)),
      'product.quality_missing',
      {
        ...this.countsData(organization),
        organizationId: organization.organizationId,
        organizationName: organization.organizationName,
      }
    )
  }

  private async notifyPlatformAdmins(counts: ProductQualityCounts): Promise<number> {
    if (counts.total === 0) return 0
    const admins = await User.query().where('platformRole', 'admin').select('id')
    const userIds = admins.map((admin) => admin.id)
    const pending = await this.withUnreadAlert(userIds, 'product.platform_quality_missing')
    return this.notifyUsers(
      userIds.filter((userId) => !pending.has(userId)),
      'product.platform_quality_missing',
      this.countsData(counts)
    )
  }

  /** Compteurs seuls, sans champ superflu (`organizationId` des lignes groupées). */
  private countsData(counts: ProductQualityCounts): ProductQualityNotificationData {
    return {
      missingImage: counts.missingImage,
      missingTranslation: counts.missingTranslation,
      total: counts.total,
    }
  }

  private async notifyUsers(
    userIds: number[],
    type: NotificationType,
    data: ProductQualityNotificationData
  ): Promise<number> {
    const recipients = [...new Set(userIds)]
    await Promise.all(recipients.map((id) => this.notifications.notify({ id }, type, data)))
    return recipients.length
  }

  /**
   * Destinataires qui ont encore une alerte du même type non lue — pour la
   * même organisation quand `organizationId` est donné (un membre peut gérer
   * plusieurs fournisseurs : l'alerte de l'un ne masque pas celle de l'autre).
   */
  private async withUnreadAlert(
    userIds: number[],
    type: NotificationType,
    organizationId?: number
  ): Promise<Set<number>> {
    if (userIds.length === 0) return new Set()
    const rows = await Notification.query()
      .whereIn('userId', userIds)
      .where('type', type)
      .whereNull('readAt')
      .if(organizationId !== undefined, (query) =>
        query.whereRaw(`data->>'organizationId' = ?`, [String(organizationId)])
      )
      .select('userId')
    return new Set(rows.map((row) => row.userId))
  }
}
