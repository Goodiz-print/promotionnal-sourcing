import {
  categoryWithDescendants,
  expandOriginZones,
  groupAttributeFilters,
  isColorAttribute,
} from './catalogue_filters.js'
import { attributeSelectionsToFilters, bucketsToRanges } from './numeric_ranges.js'
import { PRICE_BUCKETS, type ProductDirectoryFilters } from '../types/product.js'
import type {
  CatalogueFacetKey,
  CatalogueFilterContext,
  CatalogueFilterGroups,
} from '../types/catalogue_filters.js'
import type { ProductSearchFilter } from '../types/search.js'

/**
 * Clé de facette d'un attribut : les deux niveaux de la couleur sont une seule
 * facette (`color`), tout autre attribut a la sienne.
 */
export function attributeFacetKey(slug: string): CatalogueFacetKey {
  return isColorAttribute(slug) ? 'color' : `attribute:${slug}`
}

/** Prix : tranches cochées, minimum et plafond — rien si c'est la facette comptée. */
function priceFilter(
  filters: ProductDirectoryFilters,
  excluded: CatalogueFacetKey | null
): Pick<ProductSearchFilter, 'priceRanges' | 'priceFrom' | 'priceMax'> {
  if (excluded === 'price') return { priceRanges: [], priceFrom: null, priceMax: null }
  return {
    priceRanges: bucketsToRanges(filters.priceBuckets, PRICE_BUCKETS),
    priceFrom: filters.priceFrom,
    priceMax: filters.priceMax,
  }
}

/** Filtres d'attributs (valeurs, couleur, tranches), sans ceux de la facette comptée. */
function attributeFilter(
  filters: ProductDirectoryFilters,
  groups: CatalogueFilterGroups,
  excluded: CatalogueFacetKey | null
): Pick<
  ProductSearchFilter,
  'attributeGroups' | 'color' | 'attributeValueIds' | 'attributeFlags' | 'attributeRanges'
> {
  const kept = (slug: string) => attributeFacetKey(slug) !== excluded
  return {
    attributeGroups: groups.values.filter((group) => kept(group.slug)),
    color: excluded === 'color' ? null : groups.color,
    attributeValueIds: groups.unknownValueIds,
    attributeFlags: groups.flagSlugs,
    attributeRanges: attributeSelectionsToFilters(filters.attributeRanges).filter((range) =>
      kept(range.slug)
    ),
  }
}

/**
 * **La** traduction des filtres du catalogue vers le filtre du moteur
 * (ADR 0009) : la recherche, ses relâchements, les produits sponsorisés et les
 * compteurs passent tous par elle, et PostgreSQL rend le même filtre
 * (`applyProductFilter`).
 *
 * `excluded` : facette en OU dont on compte les valeurs ; sa propre sélection
 * est retirée pour que ses autres options gardent un compteur.
 */
export function toEngineFilter(
  filters: ProductDirectoryFilters,
  context: CatalogueFilterContext,
  excluded: CatalogueFacetKey | null = null
): ProductSearchFilter {
  const { referential } = context
  const groups = groupAttributeFilters(filters, referential)
  const skipped = (key: CatalogueFacetKey) => excluded === key
  return {
    categoryIds: skipped('category')
      ? []
      : categoryWithDescendants(filters.categoryId, referential.categories),
    ...attributeFilter(filters, groups, excluded),
    certificationIds: filters.certificationIds,
    supplierIds: skipped('supplier') ? [] : filters.supplierIds,
    originZones: skipped('origin') ? [] : expandOriginZones(filters.originZones),
    stockStatuses: filters.stockStatuses,
    ...priceFilter(filters, excluded),
    moqMax: skipped('moq') ? null : filters.moqMax,
    leadTimeMax: filters.leadTimeMax,
    releasedAfter: filters.newOnly ? context.newProductsSince : null,
    isEco: filters.ecoOnly,
  }
}
