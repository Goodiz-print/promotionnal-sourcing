import { decoratorsCollection } from '@japa/browser-client'
import type { Decorator } from '@japa/browser-client/types'
import type { PluginFn } from '@japa/runner/types'

/**
 * `browserContext.loginAs` de `@adonisjs/auth` appelle `context.setSession(...)`
 * sans l'attendre : la promesse rend la main avant que le cookie de session
 * soit posé dans le navigateur (lecture du cookie, commit du store, puis
 * `addCookies`). Le `visit()` qui suit part parfois sans session et la page
 * redirige vers /login (trace CI : `goto` lancé 80 ms avant `addCookies`).
 *
 * Ce décorateur mémorise la promesse du dernier `setSession` et fait attendre
 * `loginAs` jusqu'à ce qu'elle soit résolue.
 */
export const awaitedLoginDecorator: Decorator = {
  context(context) {
    let pendingSession: Promise<void> = Promise.resolve()

    const setSession = context.setSession.bind(context)
    context.setSession = (values) => {
      pendingSession = setSession(values)
      return pendingSession
    }

    const loginAs = context.loginAs.bind(context)
    context.loginAs = async (...args) => {
      await loginAs(...args)
      await pendingSession
    }
  },
}

/**
 * Plugin Japa à placer **après** `sessionBrowserClient` et `authBrowserClient` :
 * les décorateurs s'appliquent dans l'ordre d'enregistrement, celui-ci enveloppe
 * donc les méthodes qu'ils ont définies.
 */
export function awaitedLoginBrowserClient(): PluginFn {
  return () => {
    decoratorsCollection.register(awaitedLoginDecorator)
  }
}
