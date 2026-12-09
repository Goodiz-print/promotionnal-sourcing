import type { CompressionCandidate } from '#shared/types/http_compression'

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

const PARTIAL_CONTENT = 206

/**
 * Un flux SSE est du texte, donc « compressible » pour le filtre par défaut :
 * le compresseur garderait les événements en tampon et les notifications
 * temps réel n'arriveraient plus. Transmit envoie aujourd'hui
 * `Cache-Control: no-transform`, que le paquet respecte ; cette règle ne
 * dépend pas de ce détail d'implémentation : exclusion par l'URL
 * (`/__transmit/*`) et par le type, au cas où un autre flux apparaîtrait.
 */
function isRealtimeStream(url: string, contentType: unknown): boolean {
  if (url.startsWith(REALTIME_PREFIX)) return true
  return typeof contentType === 'string' && contentType.toLowerCase().startsWith(EVENT_STREAM_TYPE)
}

/**
 * Une réponse partielle (`Range` → 206, `Content-Range`) décrit des octets de
 * la ressource **non compressée** : compresser la tranche la rendrait
 * inexploitable pour le client. Le paquet `compression` ne le vérifie pas.
 */
function isPartialContent(statusCode: number, contentRange: unknown): boolean {
  return statusCode === PARTIAL_CONTENT || contentRange !== undefined
}

/** La réponse doit-elle rester non compressée, quel que soit son type ? */
export function isExcludedFromCompression(candidate: CompressionCandidate): boolean {
  return (
    isRealtimeStream(candidate.url, candidate.contentType) ||
    isPartialContent(candidate.statusCode, candidate.contentRange)
  )
}

/**
 * ETag d'une réponse qui peut partir compressée : les représentations
 * identity, gzip et br n'ont pas les mêmes octets, un ETag fort partagé
 * entre elles serait faux (RFC 9110 §8.8.1). Comme nginx, on l'affaiblit
 * (`W/`) ; la revalidation (`If-None-Match`) compare les ETags faiblement et
 * continue de répondre 304. Un ETag déjà faible ou absent est rendu tel quel.
 */
export function weakenEtag(etag: unknown): unknown {
  if (typeof etag !== 'string' || etag.startsWith('W/')) return etag
  return `W/${etag}`
}
