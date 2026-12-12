import type { AttributeDataType } from '../types/attribute.js'

/**
 * Réglages de filtre d'un attribut (ADR 0009) qui n'ont de sens que pour une
 * liste de valeurs (`type = enum`) : « liste multiple » et le mode ET.
 */

/** Vrai si `type` est une liste de valeurs, seule nature à porter ces réglages. */
export function isListAttribute(type: unknown): type is Extract<AttributeDataType, 'enum'> {
  return type === 'enum'
}

/**
 * Vrai si la valeur saisie active un réglage réservé aux listes : `true` pour
 * « liste multiple », `all` pour le mode de filtre ET. Les valeurs neutres
 * (`false`, `any`) restent acceptées pour tout type.
 */
export function requiresListAttribute(value: unknown): boolean {
  return value === true || value === 'all'
}

/** Vrai si `value` est une saisie cohérente pour un attribut de type `type`. */
export function isListSettingAllowed(type: unknown, value: unknown): boolean {
  return isListAttribute(type) || !requiresListAttribute(value)
}
