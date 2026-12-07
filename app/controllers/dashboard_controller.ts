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
 * visibles sont calculés.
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
    return inertia.render('dashboard/show', {
      dashboard: await this.service.forOrganization(organization, visibleWidgetKeys(widgets)),
      widgets,
    })
  }
}
