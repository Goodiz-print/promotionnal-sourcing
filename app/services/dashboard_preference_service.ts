import UserDashboardPreference from '#models/user_dashboard_preference'
import { resolveDashboardLayout } from '#shared/helpers/dashboard_widgets'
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
    const preference = await UserDashboardPreference.query()
      .select('id', 'widgets')
      .where('userId', user.id)
      .where('dashboard', kind)
      .first()
    return resolveDashboardLayout({ kind, available, saved: preference?.widgets ?? null })
  }

  /** Enregistre (ou remplace) la disposition de l'utilisateur pour ce tableau de bord. */
  async save(
    user: User,
    kind: DashboardKind,
    widgets: readonly DashboardWidgetState[]
  ): Promise<UserDashboardPreference> {
    return UserDashboardPreference.updateOrCreate(
      { userId: user.id, dashboard: kind },
      { widgets: widgets.map(({ key, visible }) => ({ key, visible })) }
    )
  }
}
