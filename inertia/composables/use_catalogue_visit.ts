import { router } from '@inertiajs/vue3'
import { urlFor } from '~/client'
import type { ProductDirectoryFilters } from '#shared/types/product'
import { DEFAULT_PRODUCT_SEARCH_SORT, type ProductSearchSort } from '#shared/types/search'

/** Composant Inertia de la page catalogue. */
export const CATALOGUE_PAGE = 'products/index'

/**
 * Props rechargées par une visite partielle du catalogue : résultats, filtres et
 * tout ce qui en dépend (compteurs de facettes, produits sponsorisés). Les
 * catégories et les droits ne changent pas d'une recherche à l'autre.
 */
export const CATALOGUE_PARTIAL_PROPS = [
  'products',
  'sponsored',
  'filters',
  'sort',
  'searchUnavailable',
  'imageSearch',
  'facetBar',
  'certificationFacet',
  'markingFacet',
  'numericFacets',
  'enumFacets',
]

/** Liste non vide, ou `undefined` pour laisser le paramètre hors de l'URL. */
function listParam<T>(values: readonly T[]): T[] | undefined {
  return values.length > 0 ? [...values] : undefined
}

/** `'true'` pour un interrupteur actif, sinon rien dans l'URL. */
function flagParam(value: boolean): 'true' | undefined {
  return value ? 'true' : undefined
}

/**
 * Paramètres d'URL du catalogue pour ces filtres : seuls les filtres posés
 * apparaissent. Tranches EAV encodées `slug:min:max` (borne vide = ouverte).
 */
export function catalogueQuery(filters: ProductDirectoryFilters, sort: ProductSearchSort) {
  return {
    search: filters.search || undefined,
    categoryId: filters.categoryId ?? undefined,
    madeInEurope: flagParam(filters.madeInEurope),
    attributeValueIds: listParam(filters.attributeValueIds),
    certificationIds: listParam(filters.certificationIds),
    markingTechniqueIds: listParam(filters.markingTechniqueIds),
    originZones: listParam(filters.originZones),
    stockStatuses: listParam(filters.stockStatuses),
    priceBuckets: listParam(filters.priceBuckets),
    moqBuckets: listParam(filters.moqBuckets),
    attributeRanges: listParam(
      filters.attributeRanges.map(
        (range) => `${range.slug}:${range.minValue ?? ''}:${range.maxValue ?? ''}`
      )
    ),
    newOnly: flagParam(filters.newOnly),
    ecoOnly: flagParam(filters.ecoOnly),
    sort: sort === DEFAULT_PRODUCT_SEARCH_SORT ? undefined : sort,
  }
}

/** Options d'une visite du catalogue. */
export interface CatalogueVisit {
  filters: ProductDirectoryFilters
  sort: ProductSearchSort
  page?: number
}

/** Visite partielle du catalogue : la page reste en place, seuls ses résultats changent. */
export function visitCatalogue(locale: string, { filters, sort, page = 1 }: CatalogueVisit) {
  router.get(
    urlFor('products.index', { locale }),
    { ...catalogueQuery(filters, sort), page: page > 1 ? page : undefined },
    { preserveState: true, preserveScroll: true, only: CATALOGUE_PARTIAL_PROPS }
  )
}
