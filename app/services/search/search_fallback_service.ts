import { inject } from '@adonisjs/core'
import ProductSearchService from '#services/product_search_service'
import SearchReferenceService from '#services/search/search_reference_service'
import ProductTransformer from '#transformers/product_transformer'
import { needsSearchFallback, suggestedCategories } from '#shared/helpers/search_fallback'
import type { Locale } from '#shared/types/i18n'
import type { ProductDirectoryFilters } from '#shared/types/product'
import { DEFAULT_PRODUCT_SEARCH_SORT, type ProductSearchSort } from '#shared/types/search'
import {
  NO_SEARCH_FALLBACK,
  SEARCH_NEARBY_LIMIT,
  SEARCH_SUGGESTED_CATEGORIES,
  type SearchFallbackType,
  type SuggestedCategoryType,
} from '#shared/types/search_fallback'
import type { SearchFilterChipType } from '#shared/types/search_interpretation'

/** Ce qu'il faut savoir de la recherche servie pour proposer des pistes. */
export interface SearchFallbackContext {
  filters: ProductDirectoryFilters
  chips: SearchFilterChipType[]
  /** Tri demandé : seul le tri par pertinence applique le seuil que « Produits proches » lève. */
  sort: ProductSearchSort
  page: number
  total: number
  /** Produits déjà affichés : jamais répétés dans « Produits proches ». */
  shownIds: number[]
  locale: Locale
}

/**
 * Pistes proposées quand une recherche trouve peu ou rien (lot 2) :
 *
 * - **relâcher un filtre** en un clic, avec le nombre de résultats obtenus ;
 * - **produits proches** : la même requête sans le seuil de pertinence (tri par
 *   pertinence uniquement : un tri explicite n'applique déjà aucun seuil) ;
 * - **catégories suggérées** : là où la requête, sans filtre, trouve des produits.
 *
 * Aucune piste (`NO_SEARCH_FALLBACK`) quand la recherche se suffit (assez de
 * résultats, pas de terme, page suivante) ou que le moteur est indisponible :
 * aucun appel au moteur n'est fait. Jamais `null` : une prop Inertia absente
 * d'une visite partielle garderait les pistes de la recherche précédente.
 */
@inject()
export default class SearchFallbackService {
  constructor(
    private productSearch: ProductSearchService,
    private reference: SearchReferenceService
  ) {}

  async forCatalogue(context: SearchFallbackContext): Promise<SearchFallbackType> {
    const { filters, chips, sort, page, total, shownIds, locale } = context
    if (!this.productSearch.enabled || !needsSearchFallback(filters, page, total)) {
      return NO_SEARCH_FALLBACK
    }

    const empty = total === 0
    const [relaxations, nearby, categories] = await Promise.all([
      empty ? this.productSearch.relaxations(filters, chips) : [],
      // Tri explicite : le catalogue n'a appliqué aucun seuil, rien de plus à montrer.
      sort === DEFAULT_PRODUCT_SEARCH_SORT
        ? this.productSearch.nearby(filters, SEARCH_NEARBY_LIMIT, shownIds)
        : [],
      empty ? this.categories(filters, locale) : [],
    ])

    return {
      relaxations,
      nearby: nearby.map((product) => new ProductTransformer(product, locale).toObject()),
      categories,
    }
  }

  private async categories(
    filters: ProductDirectoryFilters,
    locale: Locale
  ): Promise<SuggestedCategoryType[]> {
    const counts = await this.productSearch.categoryDistribution(
      filters.search ?? '',
      SEARCH_SUGGESTED_CATEGORIES + 1
    )
    if (counts.length === 0) return []

    const { categories } = await this.reference.labels(
      { categoryId: null, attributeValueIds: [], certificationIds: [], markingTechniqueIds: [] },
      locale,
      counts.map(({ categoryId }) => categoryId)
    )
    return suggestedCategories(counts, categories, filters.categoryId).slice(
      0,
      SEARCH_SUGGESTED_CATEGORIES
    )
  }
}
