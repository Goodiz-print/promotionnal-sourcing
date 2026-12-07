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

/**
 * Relevé du contenu de la session **sans ses messages flash** (copie profonde).
 *
 * Une autre requête peut poser un message flash pendant qu'une requête de fond
 * est en cours (un magasin en mémoire partage l'objet de session) : ce message
 * ne dit rien de ce que la requête de fond a changé, il est donc exclu.
 */
export function sessionStateWithoutFlash(
  values: Record<string, unknown>,
  flashKey: string
): Record<string, unknown> {
  return structuredClone(
    Object.fromEntries(Object.entries(values).filter(([key]) => key !== flashKey))
  )
}
