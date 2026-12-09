import env from '#start/env'
import type { RequestTimingConfig } from '#shared/types/request_timing'

/**
 * Mesure de la durée des requêtes HTTP (#345, `RequestTimingMiddleware`).
 * Voir « Mesurer les performances » dans `docs/deploiement.md`.
 */
const requestTimingConfig: RequestTimingConfig = {
  /** Au-delà (ms), la requête est loguée en `warn` au lieu de `info`. */
  slowRequestMs: env.get('HTTP_SLOW_REQUEST_MS', 1000),

  /** En-tête `Server-Timing` sur chaque réponse ; éteint par défaut (expose la durée au client). */
  serverTiming: env.get('HTTP_SERVER_TIMING', false),
}

export default requestTimingConfig
