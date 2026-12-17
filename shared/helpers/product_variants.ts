import type { VariantAttributeValueRef } from '#shared/types/product'

/** Attribut proposé sur une ligne de déclinaison : ses valeurs suffisent ici. */
interface VariantAxisValues {
  values: Array<{ id: number }>
}

/**
 * Valeur retenue pour un axe sur une déclinaison, en chaîne pour un sélecteur
 * (`''` = aucune).
 */
export function selectedAxisValue(selectedIds: number[], axis: VariantAxisValues): string {
  const found = axis.values.find((value) => selectedIds.includes(value.id))
  return found ? String(found.id) : ''
}

/**
 * Remplace la valeur d'un axe sur une déclinaison (une seule valeur par
 * attribut) en gardant celles des autres axes. `raw` vide retire la valeur.
 */
export function withAxisValue(
  selectedIds: number[],
  axis: VariantAxisValues,
  raw: string | null
): number[] {
  const own = new Set(axis.values.map((value) => value.id))
  const others = selectedIds.filter((id) => !own.has(id))
  return raw ? [...others, Number(raw)] : others
}

/**
 * Valeurs qu'une déclinaison peut porter : celles d'un attribut axe de
 * déclinaison (`attributes.is_variant_axis`). Les autres sont ignorées.
 */
export function variantAxisValueRefs(
  values: VariantAttributeValueRef[]
): Array<Omit<VariantAttributeValueRef, 'isVariantAxis'>> {
  return values
    .filter((value) => value.isVariantAxis)
    .map(({ id, attributeId }) => ({ id, attributeId }))
}

/** Deux valeurs d'un même attribut : une déclinaison n'en porte qu'une par attribut. */
export function hasSeveralValuesPerAttribute(values: Array<{ attributeId: number }>): boolean {
  return new Set(values.map((value) => value.attributeId)).size !== values.length
}
