import type { ProductDirectoryFilters } from '../types/product.js'

/** Interrupteurs booléens transverses du catalogue (made-in-Europe, nouveautés, éco). */
export const CATALOGUE_FLAGS = ['madeInEurope', 'newOnly', 'ecoOnly'] as const

export type CatalogueFlag = (typeof CATALOGUE_FLAGS)[number]

/** Facettes à sélection multiple : chaque valeur cochée compte pour un filtre. */
export const CATALOGUE_LIST_FILTERS = [
  'attributeValueIds',
  'certificationIds',
  'markingTechniqueIds',
  'originZones',
  'stockStatuses',
  'priceBuckets',
  'moqBuckets',
  'attributeRanges',
] as const

/**
 * Nombre de filtres posés sur le catalogue, **hors terme cherché** : la
 * catégorie, chaque interrupteur actif et chaque valeur cochée d'une facette.
 * Sert au compteur du bouton « Filtres » sur mobile.
 */
export function countActiveFilters(filters: ProductDirectoryFilters): number {
  const category = filters.categoryId === null ? 0 : 1
  const flags = CATALOGUE_FLAGS.filter((flag) => filters[flag]).length
  const values = CATALOGUE_LIST_FILTERS.reduce((total, key) => total + filters[key].length, 0)
  return category + flags + values
}
