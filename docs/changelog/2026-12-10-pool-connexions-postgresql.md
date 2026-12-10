# Pool de connexions PostgreSQL configurable par processus

> Date : 2026-12-10

Issue #346. `config/database.ts` ne définissait pas de `pool` : chaque processus héritait des défauts de knex (2 à 10 connexions, attente de 60 s). Depuis #333, la base est partagée par l'application web (2 instances en production), le worker `critical,default` et le worker `bulk` (jusqu'à 2 instances), sans moyen d'ajuster le nombre de connexions de chacun.

- Nouvelles variables d'environnement, toutes optionnelles, validées dans `start/env.ts` (`parseDbPoolEnv`, `shared/helpers/database_pool.ts`) et documentées dans `.env.example` :
  - `DB_POOL_MIN` (défaut 0) : connexions gardées au repos ; un worker peu actif rend toutes les siennes ;
  - `DB_POOL_MAX` (défaut 10, comme knex) : plafond de connexions du processus ;
  - `DB_POOL_ACQUIRE_TIMEOUT_MS` (défaut 10 000) : attente d'une connexion libre avant erreur, au lieu de 60 s ;
  - `DB_POOL_IDLE_TIMEOUT_MS` (défaut 30 000) : fermeture d'une connexion inutilisée.
- Une valeur négative, décimale ou non numérique, `DB_POOL_MAX=0` ou `DB_POOL_MIN` supérieur à `DB_POOL_MAX` (`resolveDbPool`, au chargement de `config/database.ts`) empêche le démarrage.
- Changement de comportement par défaut : `min` passe de 2 à 0 et l'attente d'une connexion de 60 s à 10 s. Le plafond reste 10.
- `docs/deploiement.md`, section « Pool de connexions PostgreSQL » : règle de calcul (instances × (pool + connexions Transmit) + déploiement + migration + marge ≤ `max_connections`), valeurs recommandées par application (web 2/10, worker `critical,default` 0/12, worker `bulk` 0/5) et requêtes pour lire la limite du plan, encore à vérifier.
- Tests : `tests/unit/database_pool_helpers.spec.ts`.
