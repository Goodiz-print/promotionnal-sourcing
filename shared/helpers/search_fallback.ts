import {
  SEARCH_FEW_RESULTS,
  type CategoryCount,
  type SuggestedCategoryType,
} from '../types/search_fallback.js'
import type { ProductDirectoryFilters } from '../types/product.js'

/**
 * Faut-il proposer des pistes ? Seulement pour une recherche par terme, sur la
 * première page, quand elle trouve au plus `SEARCH_FEW_RESULTS` produits.
 */
export function needsSearchFallback(
  filters: Pick<ProductDirectoryFilters, 'search'>,
  page: number,
  total: number
): boolean {
  return Boolean(filters.search) && page === 1 && total <= SEARCH_FEW_RESULTS
}

/**
 * Distribution `categoryId` du moteur (`{ "12": 40, "7": 3 }`) → les `limit`
 * catégories les plus fournies, sans les compteurs nuls ni les clés invalides.
 */
export function topCategories(
  distribution: Record<string, number>,
  limit: number
): CategoryCount[] {
  return Object.entries(distribution)
    .map(([key, count]) => ({ categoryId: Number(key), count }))
    .filter(({ categoryId, count }) => Number.isInteger(categoryId) && categoryId > 0 && count > 0)
    .sort((a, b) => b.count - a.count || a.categoryId - b.categoryId)
    .slice(0, limit)
}

/**
 * Catégories suggérées, nommées : celles de la distribution qui ont un libellé,
 * hors catégorie déjà sélectionnée (la proposer ne changerait rien).
 */
export function suggestedCategories(
  counts: CategoryCount[],
  names: Record<number, string>,
  currentCategoryId: number | null
): SuggestedCategoryType[] {
  return counts
    .filter(({ categoryId }) => categoryId !== currentCategoryId && names[categoryId])
    .map(({ categoryId, count }) => ({ id: categoryId, name: names[categoryId], count }))
}
