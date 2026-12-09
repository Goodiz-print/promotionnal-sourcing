# Mesure de la durée des requêtes HTTP et des requêtes SQL lentes

> Date : 2026-12-09

Les issues de perf (#330 à #340) n'avaient aucune mesure de production derrière
elles (issue #345). Chaque requête HTTP est désormais mesurée et loguée.

**Middleware `RequestTimingMiddleware`** (`app/middleware/request_timing_middleware.ts`),
placé **en tête** des middlewares serveur dans `start/kernel.ts` pour couvrir
toute la chaîne (middlewares, controller, rendu Inertia/SSR). Il logue avec le
logger de la requête (`request_id` inclus), message `http request` :

- champs `method`, `route` (nom de la route, à défaut son motif ; jamais l'URL),
  `status` (statut final, erreurs comprises) et `durationMs` (au dixième) ;
- niveau `info` sous le seuil, `warn` à partir de `HTTP_SLOW_REQUEST_MS`
  (défaut 1000 ms) ; une requête sans route (fichier statique, asset Vite, 404)
  n'est loguée que si elle est lente ;
- en option, `HTTP_SERVER_TIMING=true` ajoute l'en-tête
  `Server-Timing: app;desc="Application";dur=…` (DevTools). Éteint par défaut.

Le calcul (niveau de log, libellé de route, durée, en-tête) est pur, dans
`shared/helpers/request_timing.ts` ; réglages dans `config/request_timing.ts`,
variables validées dans `start/env.ts` et documentées dans `.env.example`.

**PostgreSQL** : `docs/deploiement.md` (« Mesurer les performances ») décrit
comment lire ces logs avec `clever logs` et `jq`, et les réglages à demander au
support Clever Cloud : `log_min_duration_statement = 200` et `pg_stat_statements`
(requête de classement par temps total fournie).

Aucun changement visible dans l'interface : pas de test navigateur.

Tests : `tests/unit/request_timing.spec.ts` (seuil, requête non routée, libellé
de route, conversion de durée, en-tête) et
`tests/functional/request_timing_middleware.spec.ts` (route et durée loguées en
`info` sous le seuil sans aucun `warn`, `warn` au-delà, statut 404 final, fichier
statique non logué, en-tête `Server-Timing` absent par défaut et posé quand activé).
