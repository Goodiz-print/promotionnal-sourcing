/**
 * Mesure de la durée des requêtes HTTP (#345) : middleware
 * `RequestTimingMiddleware`, helpers `#shared/helpers/request_timing`.
 */

/** Niveau de log d'une requête mesurée ; `null` = rien à loguer. */
export type RequestLogLevel = 'info' | 'warn'

/** Réglages lus dans `config/request_timing.ts`. */
export interface RequestTimingConfig {
  /** Au-delà de cette durée (ms), la requête est loguée en `warn`. */
  slowRequestMs: number
  /** Ajoute l'en-tête `Server-Timing` (durée totale) à la réponse. */
  serverTiming: boolean
}

/** Entrée du calcul du niveau de log d'une requête. */
export interface RequestLogLevelInput {
  durationMs: number
  slowRequestMs: number
  /** La requête a atteint une route (sinon : fichier statique, asset Vite, 404). */
  routed: boolean
}

/** Route atteinte, telle que la décrit `ctx.route`. */
export interface TimedRoute {
  name?: string
  pattern: string
}

/** Champs structurés du log d'une requête. */
export interface RequestTimingLog {
  method: string
  /** Nom de la route (`products.show`), à défaut son motif (`/:locale/products/:id`). */
  route: string | null
  status: number
  durationMs: number
}
