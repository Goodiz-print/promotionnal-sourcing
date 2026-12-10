/**
 * Index construit `CONCURRENTLY` par une migration (`createIndexConcurrently`,
 * `database/concurrent_index.ts`) : la table reste ouverte en écriture pendant
 * la construction.
 */
export interface ConcurrentIndex {
  name: string
  table: string
  /** Colonnes ou expressions indexées, telles qu'écrites entre parenthèses. */
  columns: string
  /** Prédicat d'un index partiel. */
  where?: string
  unique?: boolean
}

/**
 * Requête `db` (Lucid) en cours de construction, telle que la composent les
 * services de lecture (`db.from(...)`, `db.query()`). Côté serveur uniquement :
 * import de type, effacé à la compilation. Les lignes sont `unknown` : chaque
 * service les convertit explicitement (`Number(...)`, `String(...)`).
 */
export type DbQuery = import('@adonisjs/lucid/types/querybuilder').DatabaseQueryBuilderContract<
  Record<string, unknown>
>

/**
 * Réglages du pool de connexions PostgreSQL d'un processus (#346) : web, worker
 * ou commande ace. Chaque processus a son propre pool : la somme des `max` de
 * tous les processus doit tenir sous le `max_connections` du plan
 * (docs/deploiement.md, « Pool de connexions PostgreSQL »).
 */
export interface DbPoolSettings {
  /** Connexions gardées ouvertes même au repos (`0` : toutes se ferment). */
  min: number
  /** Plafond de connexions simultanées du processus. */
  max: number
  /** Attente maximale d'une connexion libre avant que la requête échoue (ms). */
  acquireTimeoutMillis: number
  /** Durée au repos après laquelle une connexion au-delà de `min` est fermée (ms). */
  idleTimeoutMillis: number
}

/** Variables d'environnement du pool, une par réglage. */
export const DB_POOL_ENV_KEYS = {
  DB_POOL_MIN: 'min',
  DB_POOL_MAX: 'max',
  DB_POOL_ACQUIRE_TIMEOUT_MS: 'acquireTimeoutMillis',
  DB_POOL_IDLE_TIMEOUT_MS: 'idleTimeoutMillis',
} as const satisfies Record<string, keyof DbPoolSettings>

export type DbPoolEnvKey = keyof typeof DB_POOL_ENV_KEYS

/**
 * Valeurs par défaut, sûres pour un processus seul : `min` 0 pour qu'un worker
 * peu actif rende ses connexions, `max` 10 comme le défaut de knex (pas de perte
 * de capacité), attente de 10 s au lieu des 60 s de knex pour qu'une saturation
 * échoue vite et se voie dans les logs.
 */
export const DB_POOL_DEFAULTS: DbPoolSettings = {
  min: 0,
  max: 10,
  acquireTimeoutMillis: 10_000,
  idleTimeoutMillis: 30_000,
}

/** Plus petite valeur acceptée pour chaque réglage. */
export const DB_POOL_MINIMUMS: DbPoolSettings = {
  min: 0,
  max: 1,
  acquireTimeoutMillis: 1,
  idleTimeoutMillis: 1,
}
