import { inject } from '@adonisjs/core'
import Notification from '#models/notification'
import Organization from '#models/organization'
import OrganizationUser from '#models/organization_user'
import User from '#models/user'
import NotificationService from '#services/notification_service'
import ProductQualityService from '#services/product_quality_service'
import {
  PRODUCT_QUALITY_ALERT_ROLES,
  type OrganizationProductQualityCounts,
  type ProductQualityAlertResult,
  type ProductQualityCounts,
} from '#shared/types/product_quality'
import type { NotificationType } from '#shared/types/notification'

/** Types d'organisation qui publient des produits. */
const SUPPLIER_ORGANIZATION_TYPES = ['supplier', 'both'] as const

/**
 * Alerte périodique (cf. `NotifyProductQualityJob`) : prévient les owners et
 * admins de chaque organisation fournisseur ayant des produits publiés sans
 * image ou sans texte fr/en, et les administrateurs plateforme des totaux.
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
    const perOrganization = await this.alertableOrganizations()
    const members = await Promise.all(perOrganization.map((counts) => this.notifyMembers(counts)))
    const admins = await this.notifyPlatformAdmins(await this.quality.countsForPlatform())

    return {
      organizations: members.filter((count) => count > 0).length,
      members: members.reduce((sum, count) => sum + count, 0),
      admins,
    }
  }

  /** Compteurs des organisations fournisseurs vivantes (non archivées). */
  private async alertableOrganizations(): Promise<OrganizationProductQualityCounts[]> {
    const counts = await this.quality.countsByOrganization()
    if (counts.length === 0) return []

    const alive = await Organization.query()
      .whereIn(
        'id',
        counts.map((row) => row.organizationId)
      )
      .whereIn('organizationType', [...SUPPLIER_ORGANIZATION_TYPES])
      .whereNull('archivedAt')
      .select('id')
    const aliveIds = new Set(alive.map((organization) => organization.id))
    return counts.filter((row) => aliveIds.has(row.organizationId))
  }

  private async notifyMembers(counts: OrganizationProductQualityCounts): Promise<number> {
    const memberships = await OrganizationUser.query()
      .where('organizationId', counts.organizationId)
      .whereHas('role', (role) => role.whereIn('slug', [...PRODUCT_QUALITY_ALERT_ROLES]))
      .select('userId')
    const userIds = memberships.map((membership) => membership.userId)
    return this.notifyUsers(userIds, 'product.quality_missing', counts)
  }

  private async notifyPlatformAdmins(counts: ProductQualityCounts): Promise<number> {
    if (counts.total === 0) return 0
    const admins = await User.query().where('platformRole', 'admin').select('id')
    return this.notifyUsers(
      admins.map((admin) => admin.id),
      'product.platform_quality_missing',
      counts
    )
  }

  /** Notifie chaque utilisateur qui n'a pas d'alerte du même type non lue. */
  private async notifyUsers(
    userIds: number[],
    type: NotificationType,
    counts: ProductQualityCounts
  ): Promise<number> {
    const pending = await this.withUnreadAlert(userIds, type)
    const recipients = [...new Set(userIds)].filter((userId) => !pending.has(userId))
    const data = {
      missingImage: counts.missingImage,
      missingTranslation: counts.missingTranslation,
      total: counts.total,
    }
    await Promise.all(recipients.map((id) => this.notifications.notify({ id }, type, data)))
    return recipients.length
  }

  private async withUnreadAlert(userIds: number[], type: NotificationType): Promise<Set<number>> {
    if (userIds.length === 0) return new Set()
    const rows = await Notification.query()
      .whereIn('userId', userIds)
      .where('type', type)
      .whereNull('readAt')
      .select('userId')
    return new Set(rows.map((row) => row.userId))
  }
}
