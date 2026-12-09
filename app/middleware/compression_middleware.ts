import type { IncomingMessage, ServerResponse } from 'node:http'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { constants } from 'node:zlib'
import compression from 'compression'
import {
  BROTLI_QUALITY,
  COMPRESSION_THRESHOLD_BYTES,
  isExcludedFromCompression,
  weakenEtag,
} from '#shared/helpers/http_compression'
import type { NodeCompressionHandler } from '#shared/types/http_compression'

/**
 * Filtre du paquet, exporté pour être testé. Il combine l'exclusion du temps
 * réel et des réponses partielles (règle pure, `isExcludedFromCompression`) et
 * le filtre par défaut : types compressibles (HTML, JSON, JS, CSS, SVG…,
 * jamais webp/png/jpeg), `Cache-Control: no-transform` respecté.
 *
 * Effet volontaire, hors helper car il écrit sur la réponse : une réponse
 * éligible voit son ETag affaibli, qu'elle parte compressée ou non (seuil,
 * `Accept-Encoding`), pour que ses représentations ne partagent pas un ETag fort.
 */
export function compressionFilter(req: IncomingMessage, res: ServerResponse): boolean {
  const excluded = isExcludedFromCompression({
    url: req.url ?? '',
    contentType: res.getHeader('Content-Type'),
    statusCode: res.statusCode,
    contentRange: res.getHeader('Content-Range'),
  })
  if (excluded || !compression.filter(req as never, res as never)) return false

  const etag = res.getHeader('ETag')
  if (etag !== undefined) res.setHeader('ETag', weakenEtag(etag) as string)
  return true
}

const compress = compression({
  threshold: COMPRESSION_THRESHOLD_BYTES,
  brotli: { params: { [constants.BROTLI_PARAM_QUALITY]: BROTLI_QUALITY } },
  filter: compressionFilter as never,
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
