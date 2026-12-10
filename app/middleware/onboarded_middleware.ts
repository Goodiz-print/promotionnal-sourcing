import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import OrganizationContextService from '#services/organization_context_service'
import { rememberMemberships } from '#abilities/membership_cache'
import { landingRouteFor } from '#shared/helpers/landing'

/**
 * Empêche l'accès aux écrans nécessitant une organisation tant que
 * l'utilisateur n'en a aucune d'utilisable. À placer après `auth` sur les
 * routes concernées (jamais sur l'onboarding).
 *
 * « Utilisable » couvre trois cas au-delà de l'absence d'organisation
 * courante : l'organisation a été **archivée**, l'utilisateur en a été
 * **retiré**, ou il vient de la **quitter**. Dans ces cas on bascule
 * silencieusement sur une autre de ses organisations, et on ne renvoie vers
 * l'onboarding qu'en dernier recours — ou vers le back-office pour un membre
 * de l'équipe plateforme, qui n'a pas à créer d'organisation.
 */
@inject()
export default class OnboardedMiddleware {
  constructor(private context: OrganizationContextService) {}

  async handle(ctx: HttpContext, next: NextFn) {
    const user = ctx.auth.user
    if (!user) return next()

    // Adhésions lues une fois pour toute la requête (#336) : les abilities du
    // controller et les props partagées d'Inertia s'en servent sans relire.
    const memberships = await this.context.membershipsFor(user)
    rememberMemberships(user, memberships)
    const hasUsableOrganization = await this.context.ensureUsableOrganization(user, memberships)
    if (!hasUsableOrganization) {
      const route = landingRouteFor({ hasOrganization: false, hasBackOffice: user.hasBackOffice })
      return ctx.response.redirect().toRoute(route, { locale: ctx.i18n.locale })
    }

    return next()
  }
}
