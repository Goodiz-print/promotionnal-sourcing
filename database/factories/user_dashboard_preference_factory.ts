import factory from '@adonisjs/lucid/factories'
import UserDashboardPreference from '#models/user_dashboard_preference'

/**
 * Disposition du back-office avec les KPI affichés en tête. `userId` est à
 * fournir par l'appelant ; `merge({ dashboard, widgets })` pour un autre cas.
 */
export const UserDashboardPreferenceFactory = factory
  .define(UserDashboardPreference, () => ({
    dashboard: 'admin' as const,
    widgets: [
      { key: 'kpis' as const, visible: true },
      { key: 'counters' as const, visible: true },
    ],
  }))
  .build()
