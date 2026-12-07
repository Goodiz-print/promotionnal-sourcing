import db from '@adonisjs/lucid/services/db'
import UserDashboardPreference from '#models/user_dashboard_preference'
import { mergeDashboardLayout, resolveDashboardLayout } from '#shared/helpers/dashboard_widgets'
import type User from '#models/user'
import type {
  DashboardKind,
  DashboardWidgetKey,
  DashboardWidgetState,
} from '#shared/types/dashboard'

/**
 * Disposition des widgets des tableaux de bord, par utilisateur : lecture
 * (fusionnée avec le catalogue et les droits du moment) et enregistrement.
 */
export default class DashboardPreferenceService {
  /**
   * Disposition à afficher : celle enregistrée, réduite aux widgets
   * `available`, complétée des widgets jamais réglés (visibilité par défaut).
   */
  async layoutFor(
    user: User,
    kind: DashboardKind,
    available: readonly DashboardWidgetKey[]
  ): Promise<DashboardWidgetState[]> {
    const saved = await this.savedWidgets(user, kind)
    return resolveDashboardLayout({ kind, available, saved })
  }

  /**
   * Enregistre la disposition envoyée, en gardant les réglages des widgets
   * qu'elle ne contient pas (devenus inaccessibles). Renvoie la disposition
   * stockée.
   */
  async save(
    user: User,
    kind: DashboardKind,
    widgets: readonly DashboardWidgetState[]
  ): Promise<DashboardWidgetState[]> {
    const saved = await this.savedWidgets(user, kind)
    const merged = mergeDashboardLayout({ kind, saved, submitted: widgets })
    await this.upsert(user, kind, merged)
    return merged
  }

  private async savedWidgets(
    user: User,
    kind: DashboardKind
  ): Promise<DashboardWidgetState[] | null> {
    const preference = await UserDashboardPreference.query()
      .select('id', 'widgets')
      .where('userId', user.id)
      .where('dashboard', kind)
      .first()
    return preference?.widgets ?? null
  }

  /**
   * Insertion ou mise à jour en une requête (`ON CONFLICT`) : deux envois
   * simultanés ne heurtent pas la contrainte unique `(user_id, dashboard)`.
   */
  private async upsert(
    user: User,
    kind: DashboardKind,
    widgets: DashboardWidgetState[]
  ): Promise<void> {
    const now = new Date()
    await db
      .table(UserDashboardPreference.table)
      .insert({
        user_id: user.id,
        dashboard: kind,
        widgets: JSON.stringify(widgets),
        created_at: now,
        updated_at: now,
      })
      .onConflict(['user_id', 'dashboard'])
      .merge(['widgets', 'updated_at'])
  }
}
