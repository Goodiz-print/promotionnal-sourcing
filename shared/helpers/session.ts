import { isDeepStrictEqual } from 'node:util'

/** Préfixe des routes techniques du temps réel (`@adonisjs/transmit`). */
const BACKGROUND_PREFIX = '/__transmit/'

/**
 * La requête est-elle une requête de fond du navigateur (abonnement au temps
 * réel), par opposition à une page ou une action de l'utilisateur ?
 */
export function isBackgroundRequest(url: string): boolean {
  return url.startsWith(BACKGROUND_PREFIX)
}

/** Les deux relevés du contenu de la session sont-ils identiques ? */
export function isSameSessionState(before: unknown, after: unknown): boolean {
  return isDeepStrictEqual(before, after)
}
