import {
  CATALOGUE_CEILING_FILTERS,
  type CatalogueCeilings,
  type ProductDirectoryFilters,
} from '../types/product.js'
import { IMAGE_SEARCH_PARAM } from '../types/image_search.js'
import { SEARCH_EXPANDED_FROM_PARAM } from '../types/search_interpretation.js'
import { DEFAULT_PRODUCT_SEARCH_SORT, type ProductSearchSort } from '../types/search.js'

/** Interrupteurs booléens transverses du catalogue (made-in-Europe, nouveautés, éco). */
export const CATALOGUE_FLAGS = ['madeInEurope', 'newOnly', 'ecoOnly'] as const

export type CatalogueFlag = (typeof CATALOGUE_FLAGS)[number]

/** Facettes à sélection multiple : chaque valeur cochée compte pour un filtre. */
export const CATALOGUE_LIST_FILTERS = [
  'attributeValueIds',
  'certificationIds',
  'markingTechniqueIds',
  'supplierIds',
  'originZones',
  'stockStatuses',
  'priceBuckets',
  'moqBuckets',
  'attributeRanges',
] as const

/**
 * Nombre de filtres posés sur le catalogue, **hors terme cherché** : la
 * catégorie, chaque interrupteur actif, chaque valeur cochée d'une facette et
 * chaque plafond libre (prix, MOQ, délai).
 * Sert au compteur du bouton « Filtres » sur mobile.
 */
export function countActiveFilters(filters: ProductDirectoryFilters): number {
  const category = filters.categoryId === null ? 0 : 1
  const flags = CATALOGUE_FLAGS.filter((flag) => filters[flag]).length
  const values = CATALOGUE_LIST_FILTERS.reduce((total, key) => total + filters[key].length, 0)
  const ceilings = CATALOGUE_CEILING_FILTERS.filter((key) => filters[key] !== null).length
  return category + flags + values + ceilings
}

/**
 * Plafonds libres (prix, MOQ, délai) de ces filtres, à recopier tels quels dans
 * le filtre du moteur : mêmes noms des deux côtés.
 */
export function pickCeilings(filters: CatalogueCeilings): CatalogueCeilings {
  return {
    priceMax: filters.priceMax,
    moqMax: filters.moqMax,
    leadTimeMax: filters.leadTimeMax,
  }
}

/** Catalogue sans aucun filtre : cible du bouton « Réinitialiser ». */
export const EMPTY_CATALOGUE_FILTERS: ProductDirectoryFilters = {
  search: null,
  categoryId: null,
  madeInEurope: false,
  attributeValueIds: [],
  certificationIds: [],
  markingTechniqueIds: [],
  supplierIds: [],
  originZones: [],
  stockStatuses: [],
  priceBuckets: [],
  moqBuckets: [],
  attributeRanges: [],
  newOnly: false,
  ecoOnly: false,
  priceMax: null,
  moqMax: null,
  leadTimeMax: null,
  imageSearchId: null,
  expandedFrom: null,
}

/** Liste non vide, ou `undefined` pour laisser le paramètre hors de l'URL. */
function listParam<T>(values: readonly T[]): T[] | undefined {
  return values.length > 0 ? [...values] : undefined
}

/** `'true'` pour un interrupteur actif, sinon rien dans l'URL. */
function flagParam(value: boolean): 'true' | undefined {
  return value ? 'true' : undefined
}

/**
 * Paramètres qui accompagnent la recherche sans être des filtres : le jeton de la
 * photo, et la phrase d'origine d'une recherche élargie (rien à rappeler sans terme).
 */
function contextParams(filters: ProductDirectoryFilters) {
  return {
    [IMAGE_SEARCH_PARAM]: filters.imageSearchId ?? undefined,
    [SEARCH_EXPANDED_FROM_PARAM]: (filters.search && filters.expandedFrom) || undefined,
  }
}

/**
 * Paramètres d'URL du catalogue pour ces filtres : seuls les filtres posés
 * apparaissent. Tranches EAV encodées `slug:min:max` (borne vide = ouverte).
 */
export function catalogueQuery(
  filters: ProductDirectoryFilters,
  sort: ProductSearchSort = DEFAULT_PRODUCT_SEARCH_SORT
) {
  return {
    search: filters.search || undefined,
    categoryId: filters.categoryId ?? undefined,
    madeInEurope: flagParam(filters.madeInEurope),
    attributeValueIds: listParam(filters.attributeValueIds),
    certificationIds: listParam(filters.certificationIds),
    markingTechniqueIds: listParam(filters.markingTechniqueIds),
    supplierIds: listParam(filters.supplierIds),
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
    priceMax: filters.priceMax ?? undefined,
    moqMax: filters.moqMax ?? undefined,
    leadTimeMax: filters.leadTimeMax ?? undefined,
    ...contextParams(filters),
    sort: sort === DEFAULT_PRODUCT_SEARCH_SORT ? undefined : sort,
  }
}
