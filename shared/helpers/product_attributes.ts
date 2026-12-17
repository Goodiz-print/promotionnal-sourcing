import type { AttributeDataType } from '#shared/types/attribute'
import type { ProductAttributesInput, ProductScalarAttributeInput } from '#shared/types/product'

/** Longueur maximale d'une valeur texte portée par un produit (`value_string`). */
export const MAX_TEXT_ATTRIBUTE_LENGTH = 255

/** Plus grande mesure saisissable : `value_number` est un `numeric(12, 2)`. */
export const MAX_NUMBER_ATTRIBUTE_VALUE = 9_999_999_999

/** Colonne de `product_attributes` qui porte la valeur d'un attribut scalaire. */
export type ScalarValueField = 'valueNumber' | 'valueBoolean' | 'valueString'

/** Type d'attribut porté par une colonne scalaire (les listes n'en ont pas). */
export type ScalarAttributeType = Exclude<AttributeDataType, 'enum'>

const SCALAR_FIELD_BY_TYPE: Record<ScalarAttributeType, ScalarValueField> = {
  number: 'valueNumber',
  boolean: 'valueBoolean',
  string: 'valueString',
}

/**
 * Colonne qui porte la valeur d'un attribut de ce type, `null` pour une liste
 * (`enum`) : une liste porte des `attribute_value_id`, pas une valeur scalaire.
 */
export function scalarValueField(type: AttributeDataType): ScalarValueField | null {
  return type === 'enum' ? null : SCALAR_FIELD_BY_TYPE[type]
}

/**
 * Valeur saisie pour un attribut scalaire, lue dans le champ qui correspond à
 * son type. `null` = non renseignée (la ligne n'est pas écrite).
 */
export function scalarValueOf(
  type: ScalarAttributeType,
  input: ProductScalarAttributeInput
): number | boolean | string | null {
  const field = SCALAR_FIELD_BY_TYPE[type]
  return input[field] ?? null
}

/** Vrai si la valeur est acceptable pour une colonne scalaire de ce type. */
export function isValidScalarValue(
  type: ScalarAttributeType,
  value: number | boolean | string
): boolean {
  if (type === 'boolean') return typeof value === 'boolean'
  if (type === 'number') {
    return typeof value === 'number' && value >= 0 && value <= MAX_NUMBER_ATTRIBUTE_VALUE
  }
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= MAX_TEXT_ATTRIBUTE_LENGTH
  )
}

/**
 * Remplace (ou retire, si `value` est `null`) la saisie scalaire d'un attribut
 * dans la liste du formulaire. Ne garde jamais deux entrées pour un même
 * attribut ; une valeur vide n'a pas de ligne.
 */
export function upsertScalarAttribute(
  inputs: ProductScalarAttributeInput[],
  attributeId: number,
  value: { valueNumber?: number | null; valueBoolean?: boolean | null; valueString?: string | null }
): ProductScalarAttributeInput[] {
  const others = inputs.filter((input) => input.attributeId !== attributeId)
  const isEmpty =
    (value.valueNumber ?? null) === null &&
    (value.valueBoolean ?? null) === null &&
    (value.valueString ?? null) === null
  if (isEmpty) return others
  return [
    ...others,
    {
      attributeId,
      valueNumber: value.valueNumber ?? null,
      valueBoolean: value.valueBoolean ?? null,
      valueString: value.valueString ?? null,
    },
  ]
}

/** Champs de saisie d'attributs d'une requête produit (absents = inchangés). */
export interface ProductAttributesFields {
  attributeValueIds?: number[]
  attributeScalars?: ProductScalarAttributeInput[]
}

/** Vrai si la requête porte une saisie d'attributs (sinon l'existant est conservé). */
export function hasAttributesInput(fields: ProductAttributesFields): boolean {
  return fields.attributeValueIds !== undefined || fields.attributeScalars !== undefined
}

/** Saisie d'attributs telle qu'attendue par `ProductAttributeService`. */
export function attributesInputOf(fields: ProductAttributesFields): ProductAttributesInput {
  return {
    valueIds: fields.attributeValueIds ?? [],
    scalars: fields.attributeScalars ?? [],
  }
}

/**
 * Libellé d'une valeur scalaire lue sur la fiche : nombre sans zéros inutiles
 * (`value_number` est un décimal), texte tel quel, `null` si aucun des deux.
 * Un oui / non n'a pas de libellé : il s'affiche selon la locale côté écran.
 */
export function scalarDisplayLabel(
  valueNumber: string | null,
  valueString: string | null
): string | null {
  if (valueString !== null) return valueString
  if (valueNumber === null) return null
  return String(Number(valueNumber))
}

/**
 * Catégorie demandée par le formulaire (rechargement partiel au changement de
 * catégorie). `undefined` = absente de la requête (on garde celle du produit) ;
 * chaîne vide ou non numérique = aucune catégorie.
 */
export function categoryIdFromFormQuery(raw: unknown, fallback: number | null): number | null {
  if (raw === undefined) return fallback
  const id = Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}
