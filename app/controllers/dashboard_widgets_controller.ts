import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import DashboardPreferenceService from '#services/dashboard_preference_service'
import {
  updateAdminDashboardWidgetsValidator,
  updateOrganizationDashboardWidgetsValidator,
} from '#validators/dashboard_preference'

/**
 * Personnalisation des tableaux de bord (panneau « Personnaliser ») : chaque
 * utilisateur règle l'ordre et la visibilité de ses propres widgets. La route
 * d'organisation est gardée par `onboarded`, celle du back-office par
 * `platformAdmin` ; l'affichage reste filtré par les droits du moment.
 */
@inject()
export default class DashboardWidgetsController {
  constructor(private preferences: DashboardPreferenceService) {}

  async updateOrganization({ auth, request, response }: HttpContext) {
    const { widgets } = await request.validateUsing(updateOrganizationDashboardWidgetsValidator)
    await this.preferences.save(auth.getUserOrFail(), 'organization', widgets)
    return response.redirect().back()
  }

  async updateAdmin({ auth, request, response }: HttpContext) {
    const { widgets } = await request.validateUsing(updateAdminDashboardWidgetsValidator)
    await this.preferences.save(auth.getUserOrFail(), 'admin', widgets)
    return response.redirect().back()
  }
}
