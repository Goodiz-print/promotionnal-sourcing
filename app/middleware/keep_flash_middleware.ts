import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { isBackgroundRequest, isSameSessionState } from '#shared/helpers/session'

/**
 * Les requêtes de fond du navigateur (temps réel, `/__transmit/*`) ne touchent
 * pas aux messages flash, qui appartiennent à la **prochaine page** affichée.
 *
 * Toute requête qui traverse la session consomme le message flash. Un
 * `POST /__transmit/subscribe` arrivé entre une action et sa redirection
 * l'emportait : le toast de confirmation n'apparaissait jamais.
 *
 * Tant que la requête n'a rien changé d'autre dans la session, celle-ci n'est
 * **pas réécrite** du tout : le message reste tel qu'il était, et une réponse
 * arrivée après celle de la page ne peut pas le faire réapparaître. Si la
 * session a changé (jeton CSRF créé, connexion restaurée), elle est enregistrée
 * normalement, messages flash reconduits.
 *
 * Placé juste après le middleware de session (`start/kernel.ts`) : l'état de
 * départ est relevé avant que les middlewares suivants n'écrivent.
 */
export default class KeepFlashMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    if (!isBackgroundRequest(ctx.request.url())) return next()

    const session = ctx.session
    // Copie : `all()` rend l'objet vivant de la session.
    const before = structuredClone(session.all())
    const response = await next()

    const untouched =
      isSameSessionState(before, session.all()) && session.responseFlashMessages.isEmpty
    if (!untouched) {
      session.reflash()
      return response
    }
    // La lecture a retiré le message flash du contenu de la session : il y est
    // remis (un magasin en mémoire partage cet objet), puis la session de cette
    // requête n'est pas enregistrée. Pas d'API pour y renoncer : `commit` est
    // neutralisé sur cet objet, propre à la requête.
    const flash = session.flashMessages.all()
    if (Object.keys(flash).length > 0) session.put(session.flashKey, flash)
    session.commit = async () => {}
    return response
  }
}
