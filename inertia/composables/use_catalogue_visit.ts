import { router } from '@inertiajs/vue3'
import { urlFor } from '~/client'
import type { ProductDirectoryFilters } from '#shared/types/product'
import type { ProductSearchSort } from '#shared/types/search'
import { catalogueQuery } from '#shared/helpers/catalogue_filters'

export { catalogueQuery }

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
  'categoryFacet',
  'facetBar',
  'commonFacetBar',
  'certificationFacet',
  'supplierFacet',
  'numericFacets',
  'enumFacets',
  'searchChips',
  'searchExpansion',
  'searchFallback',
]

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
