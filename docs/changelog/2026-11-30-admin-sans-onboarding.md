# L'équipe plateforme atterrit sur le back-office, sans onboarding

> Date : 2026-11-30

Un membre de l'équipe plateforme (`platform_role` autre que `none` : admin,
modérateur, support, analyste) qui n'appartient à aucune organisation n'est
plus envoyé sur l'écran d'onboarding (« Créer mon organisation ») : il arrive
directement sur le back-office (`/<locale>/admin`, route `admin.dashboard`).

- **Helper** `landingRouteFor` (`shared/helpers/landing.ts`) : tableau de bord
  avec une organisation, back-office pour l'équipe plateforme sans
  organisation, onboarding sinon.
- **Appliqué** à la redirection après connexion (mot de passe et passkey), au
  middleware `onboarded`, à l'écran `GET /<locale>/onboarding` (qui redirige
  désormais l'équipe plateforme) et au lien de vérification d'email.
- Un membre de l'équipe plateforme qui a une organisation garde son tableau de
  bord comme page d'atterrissage.
