/**
 * Champs d'un flux fournisseur sans colonne (`product_feed_extras`) : calcul
 * **par soustraction** (tout ce qui n'est pas persisté est archivé), valeurs
 * vides retirées, empreinte sha256 d'une sérialisation canonique. Voir
 * `docs/supplier-feeds.md`.
 */
import { canonicalJson, textHash } from './idempotency.js'
import type { FeedNode, ProductFeedExtras } from '../types/supplier_feed.js'

function isFeedNode(value: unknown): value is FeedNode {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Valeur vide : `null`, `undefined`, chaîne blanche, liste ou objet vides. */
export function isEmptyFeedValue(value: unknown): boolean {
  if (value === null || value === undefined) return true
  if (typeof value === 'string') return value.trim() === ''
  if (Array.isArray(value)) return value.length === 0
  return isFeedNode(value) && Object.keys(value).length === 0
}

function compactChildren(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(compactFeedValue).filter((item) => item !== undefined)
  }
  return isFeedNode(value) ? compactFeedNode(value) : value
}

/**
 * Valeur nettoyée en profondeur (objets et listes), `undefined` si elle est
 * vide une fois nettoyée. Les chaînes non vides sont gardées brutes.
 */
export function compactFeedValue(value: unknown): unknown {
  const compacted = compactChildren(value)
  return isEmptyFeedValue(compacted) ? undefined : compacted
}

/** Nœud sans ses valeurs vides, nettoyé en profondeur. */
export function compactFeedNode(node: object): FeedNode {
  return Object.fromEntries(
    Object.entries(node)
      .map(([key, value]) => [key, compactFeedValue(value)] as const)
      .filter(([, value]) => value !== undefined)
  )
}

/**
 * Extras d'un nœud : toutes ses clés **absentes** de `persistedKeys`, sans
 * valeur vide. Un champ ajouté plus tard au flux y entre donc seul ; un champ
 * promu en colonne en sort dès qu'il rejoint `persistedKeys`.
 */
export function feedExtras(node: object, persistedKeys: readonly string[]): FeedNode {
  const persisted = new Set(persistedKeys)
  return compactFeedNode(
    Object.fromEntries(Object.entries(node).filter(([key]) => !persisted.has(key)))
  )
}

/** Empreinte sha256 (hexadécimal, 64 caractères) des extras d'une fiche. */
export function feedExtrasHash(extras: ProductFeedExtras): string {
  return textHash(canonicalJson(extras))
}
