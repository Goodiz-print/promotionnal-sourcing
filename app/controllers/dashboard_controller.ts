import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import DashboardPreferenceService from '#services/dashboard_preference_service'
import DashboardService from '#services/dashboard_service'
import OrganizationContextService from '#services/organization_context_service'
import { organizationDashboardWidgets, visibleWidgetKeys } from '#shared/helpers/dashboard_widgets'

/**
 * Tableau de bord affiché après la connexion : synthèse de l'organisation
 * courante, côté acheteur et/ou fournisseur. Gardé par `auth` + `onboarded`.
 * Les widgets suivent la disposition choisie par l'utilisateur : seuls les
 * visibles sont calculés, et leurs données sont des props différées (`inertia.defer`).
 */
@inject()
export default class DashboardController {
  constructor(
    private context: OrganizationContextService,
    private service: DashboardService,
    private preferences: DashboardPreferenceService
  ) {}

  async show({ auth, inertia }: HttpContext) {
    const user = auth.getUserOrFail()
    const organization = await this.context.currentFor(user)
    const widgets = await this.preferences.layoutFor(
      user,
      'organization',
      organizationDashboardWidgets(organization.organizationType)
    )
    // Disposition immédiate ; synthèses (plusieurs requêtes) différées : la page s'affiche
    // avant leur calcul et un `Deferred` côté Vue affiche un squelette (#348).
    return inertia.render('dashboard/show', {
      widgets,
      dashboard: inertia.defer(
        () => this.service.forOrganization(organization, visibleWidgetKeys(widgets)),
        { rescue: true }
      ),
    })
  }
}
