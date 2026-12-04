import type { Locale } from './i18n.js'
import type { ProductDirectoryFilters, ProductType } from './product.js'
import type { ProductSearchSort } from './search.js'
import type { SearchFilterChipType } from './search_interpretation.js'

/**
 * Zéro ou peu de résultats (lot 2 de la recherche) : plutôt qu'une page vide, le
 * catalogue propose de relâcher un filtre, des produits proches et des catégories.
 *
 * Les formes envoyées en props Inertia sont des alias `type` (et non des
 * `interface`) : le typage des props sérialisées exige une signature d'index
 * implicite, que seules les alias portent.
 */

/** Jusqu'à ce nombre de résultats, la recherche est « pauvre » : des pistes sont proposées. */
export const SEARCH_FEW_RESULTS = 3

/** Nombre de produits de la section « Produits proches ». */
export const SEARCH_NEARBY_LIMIT = 6

/** Nombre de catégories suggérées. */
export const SEARCH_SUGGESTED_CATEGORIES = 4

/** Nombre maximal de filtres dont le retrait est évalué (un comptage moteur chacun). */
export const SEARCH_RELAXATION_LIMIT = 8

/**
 * Un filtre qu'on peut retirer en un clic et le nombre de résultats qu'on
 * obtiendrait. `chip` `null` : retirer **tous** les filtres (le terme est gardé).
 */
export type SearchRelaxationType = {
  chip: SearchFilterChipType | null
  count: number
}

/** Une variante d'une recherche sans résultat : les mêmes filtres moins un (ou moins tous). */
export interface RelaxationVariant {
  chip: SearchFilterChipType | null
  filters: ProductDirectoryFilters
}

/** Nombre de produits d'une catégorie dans la distribution du moteur. */
export interface CategoryCount {
  categoryId: number
  count: number
}

/** Catégorie où la requête, sans filtre, trouve des produits. */
export type SuggestedCategoryType = {
  id: number
  name: string
  count: number
}

/** Pistes proposées quand la recherche trouve peu ou rien. */
export type SearchFallbackType = {
  relaxations: SearchRelaxationType[]
  nearby: ProductType[]
  categories: SuggestedCategoryType[]
}

/** Aucune piste : la recherche se suffit, ou le moteur est indisponible. */
export const NO_SEARCH_FALLBACK: SearchFallbackType = {
  relaxations: [],
  nearby: [],
  categories: [],
}

/** Ce qu'il faut savoir de la recherche servie pour proposer des pistes. */
export interface SearchFallbackContext {
  filters: ProductDirectoryFilters
  chips: SearchFilterChipType[]
  /** Tri demandé : seul le tri par pertinence applique le seuil que « Produits proches » lève. */
  sort: ProductSearchSort
  page: number
  total: number
  /** La recherche vient d'échouer (moteur injoignable) : ne rien lui redemander. */
  unavailable: boolean
  /** Produits déjà affichés : jamais répétés dans « Produits proches ». */
  shownIds: number[]
  locale: Locale
  /**
   * Recherche par similarité d'image : les pistes (toutes calculées sur le terme)
   * ne décriraient pas ce que la photo cherche — aucune n'est proposée.
   */
  byVector?: boolean
}
