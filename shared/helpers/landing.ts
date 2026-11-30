import type { LandingRoute, LandingSubject } from '../types/auth.js'

/**
 * Page d'atterrissage d'un utilisateur connecté : son tableau de bord s'il a
 * une organisation, sinon le back-office s'il fait partie de l'équipe
 * plateforme (un admin n'a pas à créer d'organisation), sinon l'onboarding.
 */
export function landingRouteFor({ hasOrganization, hasBackOffice }: LandingSubject): LandingRoute {
  if (hasOrganization) return 'dashboard.show'
  if (hasBackOffice) return 'admin.dashboard'
  return 'onboarding.show'
}
