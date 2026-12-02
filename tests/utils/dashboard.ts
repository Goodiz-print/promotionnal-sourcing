import { UserDashboardPreferenceFactory } from '#database/factories/user_dashboard_preference_factory'
import type User from '#models/user'

/**
 * Affiche les KPI du back-office pour `user` (masqués par défaut) : à appeler
 * avant toute visite de `/admin` qui doit calculer les indicateurs.
 */
export async function withAdminKpis(user: User): Promise<User> {
  await UserDashboardPreferenceFactory.merge({
    userId: user.id,
    dashboard: 'admin',
    widgets: [{ key: 'kpis', visible: true }],
  }).create()
  return user
}
