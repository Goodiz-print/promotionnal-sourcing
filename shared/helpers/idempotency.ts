import { createHash } from 'node:crypto'
import { compareCodeUnits } from './collections.js'

/**
 * Clé d'idempotence d'un appel IA : sha256 d'une sérialisation JSON stable
 * (clés triées) des entrées qui déterminent le résultat. Même entrées → même
 * clé, quel que soit l'ordre des propriétés.
 */
export function idempotencyKey(parts: Record<string, unknown>): string {
  return createHash('sha256').update(canonicalJson(parts)).digest('hex')
}

/** Hash sha256 d'un texte (hash du texte source dans une clé d'idempotence). */
export function textHash(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

/**
 * Sérialisation JSON canonique : clés triées (par unités de code), propriétés
 * `undefined` écartées. Même contenu → même chaîne, quel que soit l'ordre des
 * propriétés : base des empreintes sha256 (idempotence IA, extras de flux).
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([a], [b]) => compareCodeUnits(a, b))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
    return `{${entries.join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}
