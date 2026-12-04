import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * Laisse les messages flash à la requête suivante, pour les routes techniques
 * que le navigateur appelle en tâche de fond (abonnement au temps réel).
 *
 * Un message flash appartient à la **prochaine page** affichée. Or toute requête
 * qui traverse la session le consomme : un `POST /__transmit/subscribe` arrivé
 * entre une action et sa redirection emportait le message, et le toast de
 * confirmation n'apparaissait jamais.
 */
export default class KeepFlashMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    ctx.session.reflash()
    return next()
  }
}
