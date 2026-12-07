import { createHash } from 'node:crypto'

/**
 * Empreinte d'une session pour le journal des recherches : permet de reconnaître
 * les recherches successives d'un même visiteur sans conserver l'identifiant de
 * session lui-même (qui donnerait accès à la session). `null` sans session.
 */
export function searchSessionKey(sessionId: string | null | undefined): string | null {
  return sessionId ? createHash('sha256').update(sessionId).digest('hex') : null
}

/**
 * `next` prolonge-t-il (ou raccourcit-il) la frappe de `previous` ? Vrai quand
 * l'un des deux termes est le début de l'autre : « sty » → « stylo » (frappe en
 * cours) ou « stylo bille » → « stylo » (correction). Deux termes identiques ne
 * sont pas une continuation (c'est une répétition), pas plus qu'une navigation
 * sans terme.
 */
export function isTypingContinuation(previous: string | null, next: string | null): boolean {
  if (!previous || !next || previous === next) return false
  return next.startsWith(previous) || previous.startsWith(next)
}
