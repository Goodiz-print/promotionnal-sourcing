import { createHash } from 'node:crypto'
import type { Translations } from '../types/i18n.js'

/**
 * Serveur uniquement (`node:crypto`) : séparé de `i18n_dictionary` pour que le
 * bundle navigateur n'importe jamais ce module.
 */

/** Longueur de la version : 16 caractères hexadécimaux (64 bits) suffisent. */
const VERSION_LENGTH = 16

/**
 * Version d'un dictionnaire : hash SHA-256 de son contenu, indépendant de l'ordre
 * des clés. Deux contenus identiques ont la même version, tout changement la modifie.
 */
export function dictionaryVersion(messages: Translations): string {
  const entries = Object.entries(messages).sort(([a], [b]) => (a < b ? -1 : 1))
  return createHash('sha256').update(JSON.stringify(entries)).digest('hex').slice(0, VERSION_LENGTH)
}
