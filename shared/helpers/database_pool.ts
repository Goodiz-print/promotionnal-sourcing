import {
  DB_POOL_DEFAULTS,
  DB_POOL_ENV_KEYS,
  DB_POOL_MINIMUMS,
  type DbPoolEnvKey,
  type DbPoolSettings,
} from '../types/database.js'

const isDbPoolEnvKey = (key: string): key is DbPoolEnvKey => Object.hasOwn(DB_POOL_ENV_KEYS, key)

/**
 * Valide une variable du pool (`DB_POOL_MIN`, `DB_POOL_MAX`,
 * `DB_POOL_ACQUIRE_TIMEOUT_MS`, `DB_POOL_IDLE_TIMEOUT_MS`), avec la signature
 * d'un validateur de `start/env.ts`. Absente ou vide : la valeur par défaut. Lève
 * si ce n'est pas un entier au moins égal au minimum du réglage, pour qu'une
 * faute de frappe fasse échouer le démarrage.
 */
export function parseDbPoolEnv(key: string, raw?: string): number {
  if (!isDbPoolEnvKey(key)) throw new Error(`Unknown database pool variable "${key}"`)

  const setting = DB_POOL_ENV_KEYS[key]
  const value = (raw ?? '').trim()
  if (value === '') return DB_POOL_DEFAULTS[setting]

  const parsed = Number(value)
  const minimum = DB_POOL_MINIMUMS[setting]
  if (!Number.isInteger(parsed) || parsed < minimum) {
    throw new Error(`${key} must be an integer >= ${minimum}, got "${value}"`)
  }
  return parsed
}

/**
 * Réglages du pool knex d'un processus. Lève si `min` dépasse `max` : chaque
 * variable est validée seule par `start/env.ts`, la cohérence entre elles se
 * vérifie ici, au chargement de `config/database.ts`.
 */
export function resolveDbPool(settings: DbPoolSettings): DbPoolSettings {
  if (settings.min > settings.max) {
    throw new Error(`DB_POOL_MIN (${settings.min}) must not exceed DB_POOL_MAX (${settings.max})`)
  }
  return { ...settings }
}
