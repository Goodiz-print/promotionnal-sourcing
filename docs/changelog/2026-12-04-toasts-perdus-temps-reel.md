# Toasts de confirmation perdus après une action

> Date : 2026-12-04

Le toast qui confirme une action (« Campagne lancée », « Contact supprimé. »…)
n'apparaissait parfois pas, alors que l'action avait bien réussi.

- **Cause** : le layout de chaque page connectée ouvre le flux de notifications
  en temps réel, puis s'abonne à ses canaux (`POST /__transmit/subscribe`). Quand
  cet abonnement arrivait entre une action et sa redirection, il consommait le
  message flash de la session, destiné à la page suivante.
- **Correctif** : middleware `KeepFlashMiddleware`
  (`app/middleware/keep_flash_middleware.ts`), placé juste après le middleware
  de session dans `start/kernel.ts` et actif sur les seules routes
  `/__transmit/*`. Tant qu'une telle requête ne change rien d'autre à la
  session, celle-ci n'est **pas réécrite** : le message flash reste en place
  pour la page suivante, et une réponse arrivée en retard ne peut pas le faire
  réapparaître (toast en double). Si la session a changé (jeton CSRF créé,
  connexion restaurée), elle est enregistrée et les messages flash reconduits.
- **Tests** : `tests/functional/keep_flash_middleware.spec.ts` (un abonnement
  ne réécrit pas la session ; une page ordinaire consomme toujours le message),
  `tests/unit/keep_flash_middleware.spec.ts` et `tests/unit/session_helper.spec.ts`. La suite navigateur, où le défaut faisait tomber un test de toast
  au hasard, repasse entièrement.
