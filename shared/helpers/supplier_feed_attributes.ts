import type {
  NormalizedProduct,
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

/** Valeurs distinctes, triées. */
function distinctSorted(labels: string[]): string[] {
  return [...new Set(labels)].sort()
}

/**
 * Tailles brutes dont **une partie au moins** n'est pas reconnue, triées :
 * pointure (« 38 »), « MUJ », mais aussi une taille tronquée (« XL/XX ») dont
 * seule une partie est rapprochée. Dédoublonnées avant le rapprochement.
 */
export function unmatchedSizeLabels(
  products: NormalizedProduct[],
  sizes: SupplierReferences['sizes']
): string[] {
  const labels = products
    .flatMap((product) => product.variants)
    .flatMap((variant) => (variant.sizeLabel ? [variant.sizeLabel] : []))
  return distinctSorted(labels).filter((label) => sizes.unmatchedParts(label).length > 0)
}

/**
 * Libellés de technique de marquage sans correspondance, triés. Dédoublonnés
 * avant le rapprochement : chaque libellé n'est rapproché qu'une fois.
 */
export function unmatchedTechniqueLabels(
  products: NormalizedProduct[],
  techniques: SupplierReferences['techniques']
): string[] {
  const labels = products
    .flatMap((product) => product.markingPositions)
    .flatMap((position) => position.techniques)
    .map((technique) => technique.label)
  return distinctSorted(labels).filter((label) => techniques.match(label) === null)
}

/** Libellés de certification sans label du référentiel (« PETA »…), dédoublonnés et triés. */
export function unmatchedCertificationLabels(
  products: NormalizedProduct[],
  certifications: SupplierReferences['certifications']
): string[] {
  const labels = products.flatMap((product) => product.certificationLabels)
  return distinctSorted(labels).filter((label) => certifications.match(label) === null)
}

/** Labels du référentiel reconnus dans les libellés de certification d'une fiche. */
export function productCertificationIds(
  product: NormalizedProduct,
  certifications: SupplierReferences['certifications']
): number[] {
  return product.certificationLabels.flatMap((label) => certifications.match(label) ?? [])
}
