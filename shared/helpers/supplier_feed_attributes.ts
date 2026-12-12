import type {
  NormalizedVariant,
  SupplierReferences,
  VariantAttributeValueIds,
} from '#shared/types/supplier_feed'

type VariantReferences = Pick<SupplierReferences, 'colors' | 'sizes' | 'values'>

/**
 * Couleur d'une déclinaison : la nuance reconnue entraîne sa famille
 * (attributs distincts `color-shade` / `color`). Libellé non reconnu
 * (« Royal ») : repli sur la famille annoncée par le flux.
 */
export function variantColorIds(variant: NormalizedVariant, refs: VariantReferences): number[] {
  const colorId =
    refs.colors.match(variant.colorLabel) ?? refs.colors.match(variant.colorGroupLabel)
  if (colorId === null) return []
  const parent = refs.values.get(colorId)?.parentValueId
  return parent ? [colorId, parent] : [colorId]
}

/**
 * Couleur et taille d'une déclinaison. Une déclinaison ne porte qu'une valeur
 * par attribut (contrainte unique `variant_id, attribute_id`) : une taille
 * double (« M/L ») ne va qu'aux facettes de la fiche, qui portent les deux.
 */
export function variantAttributeValueIds(
  variant: NormalizedVariant,
  refs: VariantReferences
): VariantAttributeValueIds {
  const colors = variantColorIds(variant, refs)
  const sizes = refs.sizes.match(variant.sizeLabel)
  const variantSizes = sizes.length === 1 ? sizes : []
  return { variant: [...colors, ...variantSizes], facets: [...colors, ...sizes] }
}
