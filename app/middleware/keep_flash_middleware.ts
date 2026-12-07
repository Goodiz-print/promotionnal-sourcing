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
 * Le message est remis **avant** la suite du traitement, pas après : un
 * magasin en mémoire (tests) partage l'objet de session entre les requêtes, et
 * la lecture l'en retire. Remis seulement à la fin, il manquait à toute
 * redirection lue pendant ce temps — un `/__transmit/events` reste ouvert tant
 * que la page vit — et le toast attendu par le test navigateur n'arrivait pas.
 *
 * Placé juste après le middleware de session (`start/kernel.ts`) : l'état de
 * départ est relevé avant que les middlewares suivants n'écrivent.
 */
export default class KeepFlashMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    if (!isBackgroundRequest(ctx.request.url())) return next()

    const session = ctx.session
    // La lecture a retiré le message flash du contenu de la session : il y est
    // remis tout de suite (copie : `all()` rend l'objet vivant du magasin flash).
    const flash = structuredClone(session.flashMessages.all())
    if (Object.keys(flash).length > 0) session.put(session.flashKey, flash)
    // Copie : `all()` rend l'objet vivant de la session.
    const before = structuredClone(session.all())
    const response = await next()

    const untouched =
      isSameSessionState(before, session.all()) && session.responseFlashMessages.isEmpty
    if (!untouched) {
      session.reflash()
      return response
    }
    // Session inchangée : elle n'est pas enregistrée. Pas d'API pour y renoncer :
    // `commit` est neutralisé sur cet objet, propre à la requête.
    session.commit = async () => {}
    return response
  }
}
