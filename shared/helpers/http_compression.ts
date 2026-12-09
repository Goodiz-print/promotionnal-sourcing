/**
 * Compression des réponses HTTP (brotli/gzip, `CompressionMiddleware`,
 * ADR 0008). Règles pures : le middleware les applique à chaque réponse.
 */

/** En dessous de ce poids, compresser coûte plus que ce qu'on gagne (en-têtes, CPU). */
export const COMPRESSION_THRESHOLD_BYTES = 1024

/**
 * Qualité brotli des réponses compressées à la volée : 4 compresse déjà mieux
 * que gzip -6 pour un coût CPU comparable ; au-delà, le gain ne paie plus le
 * temps passé à chaque requête.
 */
export const BROTLI_QUALITY = 4

/** Préfixe des routes du temps réel (`@adonisjs/transmit`) : flux SSE et abonnements. */
const REALTIME_PREFIX = '/__transmit/'

/** Type des flux SSE, à ne jamais mettre en tampon dans un compresseur. */
const EVENT_STREAM_TYPE = 'text/event-stream'

/**
 * La réponse doit-elle rester non compressée, quel que soit son type ?
 *
 * Un flux SSE est du texte, donc « compressible » pour le filtre par défaut :
 * le compresseur garderait les événements en tampon et les notifications
 * temps réel n'arriveraient plus. Transmit envoie aujourd'hui
 * `Cache-Control: no-transform`, que le paquet respecte ; cette règle ne
 * dépend pas de ce détail d'implémentation : exclusion par l'URL
 * (`/__transmit/*`) et par le type, au cas où un autre flux apparaîtrait.
 */
export function isExcludedFromCompression(url: string, contentType: unknown): boolean {
  if (url.startsWith(REALTIME_PREFIX)) return true
  return typeof contentType === 'string' && contentType.toLowerCase().startsWith(EVENT_STREAM_TYPE)
}
