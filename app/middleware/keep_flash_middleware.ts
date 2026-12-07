import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import {
  isBackgroundRequest,
  isSameSessionState,
  sessionStateWithoutFlash,
} from '#shared/helpers/session'

/**
 * Les requêtes de fond du navigateur (temps réel, `/__transmit/*`) ne touchent
 * pas aux messages flash, qui appartiennent à la **prochaine page** affichée.
 *
 * Toute requête qui traverse la session consomme le message flash. Un
 * `POST /__transmit/subscribe` arrivé entre une action et sa redirection
 * l'emportait : le toast de confirmation n'apparaissait jamais.
 *
 * 1. Le message lu est remis dans la session **dès le départ**, avant la suite
 *    du traitement : un magasin en mémoire (tests) partage l'objet de session
 *    entre les requêtes en vol, une redirection lue pendant ce temps (un
 *    `/__transmit/events` reste ouvert tant que la page vit) doit l'y trouver.
 * 2. Session inchangée (messages flash exclus) : elle n'est **pas réécrite** du
 *    tout ; une réponse arrivée après celle de la page ne peut rien écraser.
 * 3. Session changée (jeton CSRF créé, connexion restaurée) : enregistrée
 *    normalement, avec le message remis à l'étape 1. Les messages flash sont
 *    exclus de la comparaison : une action concurrente qui en pose un
 *    (`POST` → redirection) n'est pas un changement de la requête de fond, et
 *    la « reconduction » de son message périmé (vide) effaçait celui de l'action.
 * 4. La requête de fond pose elle-même un message : reconduction, fusionnée.
 *
 * Placé juste après le middleware de session (`start/kernel.ts`) : l'état de
 * départ est relevé avant que les middlewares suivants n'écrivent.
 */
export default class KeepFlashMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    if (!isBackgroundRequest(ctx.request.url())) return next()

    const session = ctx.session
    // Copie : `all()` rend l'objet vivant du magasin flash.
    const flash = structuredClone(session.flashMessages.all())
    if (Object.keys(flash).length > 0) session.put(session.flashKey, flash)
    const before = sessionStateWithoutFlash(session.all(), session.flashKey)
    const response = await next()

    if (!session.responseFlashMessages.isEmpty) {
      session.reflash()
      return response
    }
    const after = sessionStateWithoutFlash(session.all(), session.flashKey)
    if (isSameSessionState(before, after)) {
      // Pas d'API pour renoncer à l'enregistrement : `commit` est neutralisé
      // sur cet objet, propre à la requête.
      session.commit = async () => {}
    }
    return response
  }
}
