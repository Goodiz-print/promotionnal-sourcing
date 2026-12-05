import { inject } from '@adonisjs/core'
import ProductSearchService from '#services/product_search_service'
import SearchReferenceService from '#services/search/search_reference_service'
import ProductTransformer from '#transformers/product_transformer'
import { needsSearchFallback, suggestedCategories } from '#shared/helpers/search_fallback'
import type { Locale } from '#shared/types/i18n'
import type { ProductDirectoryFilters } from '#shared/types/product'
import { DEFAULT_PRODUCT_SEARCH_SORT } from '#shared/types/search'
import {
  NO_SEARCH_FALLBACK,
  SEARCH_NEARBY_LIMIT,
  SEARCH_SUGGESTED_CATEGORIES,
  type SearchFallbackContext,
  type SearchFallbackType,
  type SuggestedCategoryType,
} from '#shared/types/search_fallback'

/**
 * Pistes proposées quand une recherche trouve peu ou rien (lot 2) :
 *
 * - **relâcher un filtre** en un clic, avec le nombre de résultats obtenus ;
 * - **produits proches** : la même requête sans le seuil de pertinence (tri par
 *   pertinence uniquement : un tri explicite n'applique déjà aucun seuil) ;
 * - **catégories suggérées** : là où la requête, sans filtre, trouve des produits.
 *
 * Aucune piste (`NO_SEARCH_FALLBACK`) quand la recherche se suffit (assez de
 * résultats, pas de terme, page suivante) ou que le moteur est indisponible —
 * inerte, ou injoignable pour la recherche qu'on vient de servir (`unavailable`) :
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
    // Recherche qui vient d'échouer : le moteur ne répondra pas mieux aux comptages.
    const available = this.productSearch.enabled && !context.unavailable
    const applicable = !context.byVector && needsSearchFallback(filters, page, total)
    if (!available || !applicable) {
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
      {
        categoryId: null,
        attributeValueIds: [],
        certificationIds: [],
        markingTechniqueIds: [],
        supplierIds: [],
      },
      locale,
      counts.map(({ categoryId }) => categoryId)
    )
    return suggestedCategories(counts, categories, filters.categoryId).slice(
      0,
      SEARCH_SUGGESTED_CATEGORIES
    )
  }
}
