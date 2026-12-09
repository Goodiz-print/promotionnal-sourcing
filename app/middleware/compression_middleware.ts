import type { IncomingMessage, ServerResponse } from 'node:http'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { constants } from 'node:zlib'
import compression from 'compression'
import {
  BROTLI_QUALITY,
  COMPRESSION_THRESHOLD_BYTES,
  isExcludedFromCompression,
} from '#shared/helpers/http_compression'

/**
 * Le paquet `compression` est typé pour Express ; il ne lit pourtant que les
 * objets `http` de Node, ceux qu'AdonisJS expose (`request.request`,
 * `response.response`).
 */
type NodeCompressionHandler = (
  req: IncomingMessage,
  res: ServerResponse,
  next: (error?: unknown) => void
) => void

/**
 * Le filtre combine l'exclusion du temps réel (règle pure, testée) et le
 * filtre par défaut du paquet : types compressibles (HTML, JSON, JS, CSS, SVG…,
 * jamais webp/png/jpeg), `Cache-Control: no-transform` respecté.
 */
const compress = compression({
  threshold: COMPRESSION_THRESHOLD_BYTES,
  brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY } },
  filter: (req, res) =>
    !isExcludedFromCompression(req.url ?? '', res.getHeader('Content-Type')) &&
    compression.filter(req, res),
}) as unknown as NodeCompressionHandler

/**
 * Compresse les réponses texte en brotli ou gzip selon `Accept-Encoding`
 * (issue #332, ADR 0008). Middleware serveur placé avant `static` : les assets
 * Vite, le HTML SSR et le JSON Inertia passent tous par lui.
 *
 * Le paquet remplace `write`/`end` de la réponse Node : il suffit de
 * l'appeler une fois avant le reste de la chaîne.
 */
export default class CompressionMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    await new Promise<void>((resolve, reject) => {
      compress(ctx.request.request, ctx.response.response, (error) =>
        error ? reject(error) : resolve()
      )
    })
    return next()
  }
}
