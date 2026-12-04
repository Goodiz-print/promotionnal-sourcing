# Toasts de confirmation perdus après une action

> Date : 2026-12-04

Le toast qui confirme une action (« Campagne lancée », « Contact supprimé. »…)
n'apparaissait parfois pas, alors que l'action avait bien réussi.

- **Cause** : le layout de chaque page connectée ouvre le flux de notifications
  en temps réel, puis s'abonne à ses canaux (`POST /__transmit/subscribe`). Quand
  cet abonnement arrivait entre une action et sa redirection, il consommait le
  message flash de la session, destiné à la page suivante.
- **Correctif** : middleware nommé `keepFlash`
  (`app/middleware/keep_flash_middleware.ts`), posé sur les trois routes
  `/__transmit/*` dans `start/routes.ts`. Il reconduit les messages flash
  (`session.reflash()`) : ces requêtes de fond ne les consomment plus.
- **Tests** : `tests/functional/keep_flash_middleware.spec.ts` (un abonnement
  laisse le message à la page suivante ; une page ordinaire le consomme
  toujours). La suite navigateur, où le défaut faisait tomber un test de toast
  au hasard, repasse entièrement.
