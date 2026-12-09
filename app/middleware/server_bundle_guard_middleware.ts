import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { isServerBundlePath } from '#shared/helpers/static_cache'

/**
 * Bloque l'accès au bundle SSR (`/assets/server/*`). `@adonisjs/vite` l'écrit
 * obligatoirement dans `public/assets/server/`, que le middleware static
 * servirait sinon à n'importe qui. Middleware serveur placé **avant** le
 * middleware static dans `start/kernel.ts`.
 *
 * Réponse 404 brute : la page 404 du gestionnaire d'erreurs passe par
 * `ctx.inertia`, pas encore initialisé à ce stade de la chaîne.
 */
export default class ServerBundleGuardMiddleware {
  handle({ request, response }: HttpContext, next: NextFn) {
    if (isServerBundlePath(request.url())) return response.notFound('Not found')

    return next()
  }
}
