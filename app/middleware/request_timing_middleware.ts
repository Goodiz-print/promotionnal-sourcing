import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import requestTimingConfig from '#config/request_timing'
import {
  elapsedMs,
  requestLogLevel,
  routeLabel,
  serverTimingHeader,
} from '#shared/helpers/request_timing'
import type { RequestTimingLog } from '#shared/types/request_timing'

/**
 * Mesure chaque requête HTTP (#345) et la logue avec le logger de la requête
 * (`request_id` inclus) : méthode, route (nom, pas l'URL), statut, durée.
 * `warn` au-delà de `HTTP_SLOW_REQUEST_MS`, `info` sinon ; une requête qui n'a
 * atteint aucune route (fichier statique, asset Vite) n'est loguée que si elle est lente.
 *
 * Premier middleware serveur (`start/kernel.ts`) : la durée couvre toute la
 * chaîne, middlewares, controller et rendu Inertia/SSR compris. Le routeur
 * renseigne `ctx.route` pendant `next()`, et une erreur levée plus bas est déjà
 * transformée en réponse quand `next()` rend la main : le statut lu est le final.
 * Seule l'écriture du corps (`response.finish()` : compression, flux SSE de Transmit)
 * n'est pas comptée.
 */
export default class RequestTimingMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const startNs = process.hrtime.bigint()
    await next()
    const durationMs = elapsedMs(startNs, process.hrtime.bigint())

    this.addServerTiming(ctx, durationMs)
    this.log(ctx, durationMs)
  }

  /** Effet sur la réponse : en-tête posé tant qu'elle n'est pas partie (Vite en dev l'envoie lui-même). */
  private addServerTiming(ctx: HttpContext, durationMs: number) {
    if (!requestTimingConfig.serverTiming || ctx.response.response.headersSent) return
    ctx.response.header('Server-Timing', serverTimingHeader(durationMs))
  }

  /** Effet : écriture du log, au niveau calculé par `requestLogLevel`. */
  private log(ctx: HttpContext, durationMs: number) {
    const level = requestLogLevel({
      durationMs,
      slowRequestMs: requestTimingConfig.slowRequestMs,
      routed: ctx.route !== undefined,
    })
    if (!level) return

    const entry: RequestTimingLog = {
      method: ctx.request.method(),
      route: routeLabel(ctx.route),
      status: ctx.response.getStatus(),
      durationMs,
    }
    ctx.logger[level](entry, 'http request')
  }
}
