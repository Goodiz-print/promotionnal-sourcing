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

/** Axe proposé sur une ligne de déclinaison : son identifiant et ses valeurs. */
interface VariantAxisRef extends VariantAxisValues {
  id: number
}

/**
 * Valeurs d'une déclinaison après un changement des axes proposés (nouvelle
 * catégorie) : celles d'un axe **retiré** de la liste partent, sinon elles
 * resteraient cachées et seraient enregistrées. Une valeur qu'aucun des deux
 * jeux n'affiche (taille importée sur une catégorie sans taille) est gardée.
 */
export function withoutDroppedAxisValues(
  selectedIds: number[],
  previousAxes: VariantAxisRef[],
  nextAxes: VariantAxisRef[]
): number[] {
  const kept = new Set(nextAxes.map((axis) => axis.id))
  const dropped = new Set(
    previousAxes
      .filter((axis) => !kept.has(axis.id))
      .flatMap((axis) => axis.values.map((value) => value.id))
  )
  return selectedIds.filter((id) => !dropped.has(id))
}
