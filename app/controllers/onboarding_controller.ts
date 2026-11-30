import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import { onboardingValidator } from '#validators/onboarding'
import OnboardingService from '#services/onboarding_service'
import { landingRouteFor } from '#shared/helpers/landing'

@inject()
export default class OnboardingController {
  constructor(private service: OnboardingService) {}

  /**
   * Écran d'onboarding (choix acheteur/fournisseur + nom d'organisation).
   * Un utilisateur déjà rattaché à une organisation est renvoyé au tableau de
   * bord, un membre de l'équipe plateforme sans organisation au back-office.
   */
  async show({ auth, inertia, response, i18n }: HttpContext) {
    const user = auth.getUserOrFail()
    const route = landingRouteFor({
      hasOrganization: Boolean(user.currentOrganizationId),
      hasBackOffice: user.hasBackOffice,
    })
    if (route !== 'onboarding.show') {
      return response.redirect().toRoute(route, { locale: i18n.locale })
    }

    return inertia.render('onboarding/index', {})
  }

  /**
   * Crée la première organisation de l'utilisateur puis le redirige au tableau de bord.
   */
  async store({ auth, request, response, i18n, session }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(onboardingValidator)

    await this.service.completeOnboarding(user, payload)

    session.flash('success', i18n.t('onboarding.success'))
    return response.redirect().toRoute('dashboard.show', { locale: i18n.locale })
  }
}
