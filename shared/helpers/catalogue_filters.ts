import {
  CATALOGUE_CEILING_FILTERS,
  DEFAULT_NEW_PRODUCT_WINDOW_MONTHS,
  type CatalogueCeilings,
  type OriginZone,
  type ProductDirectoryFilters,
} from '../types/product.js'
import {
  COLOR_ATTRIBUTE_SLUG,
  COLOR_SHADE_ATTRIBUTE_SLUG,
  type AttributeValueGroup,
  type CatalogueFilterGroups,
  type CatalogueFilterReferential,
  type ColorFilterGroup,
  type FilterAttribute,
  type FilterCategory,
} from '../types/catalogue_filters.js'
import { IMAGE_SEARCH_PARAM } from '../types/image_search.js'
import { SEARCH_EXPANDED_FROM_PARAM } from '../types/search_interpretation.js'
import { DEFAULT_PRODUCT_SEARCH_SORT, type ProductSearchSort } from '../types/search.js'

/** Interrupteurs booléens transverses du catalogue (nouveautés, éco). */
export const CATALOGUE_FLAGS = ['newOnly', 'ecoOnly'] as const

export type CatalogueFlag = (typeof CATALOGUE_FLAGS)[number]

/** Facettes à sélection multiple : chaque valeur cochée compte pour un filtre. */
export const CATALOGUE_LIST_FILTERS = [
  'attributeValueIds',
  'attributeFlagIds',
  'certificationIds',
  'supplierIds',
  'originZones',
  'stockStatuses',
  'priceBuckets',
  'attributeRanges',
] as const

/**
 * Nombre de filtres posés sur le catalogue, **hors terme cherché** : la
 * catégorie, chaque interrupteur actif, chaque valeur cochée d'une facette, le
 * prix minimum et chaque plafond libre (prix, MOQ, délai).
 * Sert au compteur du bouton « Filtres » sur mobile.
 */
export function countActiveFilters(filters: ProductDirectoryFilters): number {
  const category = filters.categoryId === null ? 0 : 1
  const flags = CATALOGUE_FLAGS.filter((flag) => filters[flag]).length
  const values = CATALOGUE_LIST_FILTERS.reduce((total, key) => total + filters[key].length, 0)
  const ceilings = CATALOGUE_CEILING_FILTERS.filter((key) => filters[key] !== null).length
  const floor = filters.priceFrom === null ? 0 : 1
  return category + flags + values + ceilings + floor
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
  attributeValueIds: [],
  attributeFlagIds: [],
  certificationIds: [],
  supplierIds: [],
  originZones: [],
  stockStatuses: [],
  priceBuckets: [],
  attributeRanges: [],
  newOnly: false,
  ecoOnly: false,
  priceFrom: null,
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
    attributeValueIds: listParam(filters.attributeValueIds),
    attributeFlagIds: listParam(filters.attributeFlagIds),
    certificationIds: listParam(filters.certificationIds),
    supplierIds: listParam(filters.supplierIds),
    originZones: listParam(filters.originZones),
    stockStatuses: listParam(filters.stockStatuses),
    priceBuckets: listParam(filters.priceBuckets),
    attributeRanges: listParam(
      filters.attributeRanges.map(
        (range) => `${range.slug}:${range.minValue ?? ''}:${range.maxValue ?? ''}`
      )
    ),
    newOnly: flagParam(filters.newOnly),
    ecoOnly: flagParam(filters.ecoOnly),
    priceFrom: filters.priceFrom ?? undefined,
    priceMax: filters.priceMax ?? undefined,
    moqMax: filters.moqMax ?? undefined,
    leadTimeMax: filters.leadTimeMax ?? undefined,
    ...contextParams(filters),
    sort: sort === DEFAULT_PRODUCT_SEARCH_SORT ? undefined : sort,
  }
}

/** Slugs des deux attributs de couleur (famille, nuance) : un seul filtre à l'écran. */
const COLOR_SLUGS: readonly string[] = [COLOR_ATTRIBUTE_SLUG, COLOR_SHADE_ATTRIBUTE_SLUG]

/** Cet attribut est-il l'un des deux niveaux de la couleur ? */
export function isColorAttribute(slug: string): boolean {
  return COLOR_SLUGS.includes(slug)
}

/** Identifiants sans doublon, dans l'ordre de première apparition. */
function distinctIds(ids: readonly number[]): number[] {
  return [...new Set(ids)]
}

/** Attribut d'une valeur cochée, ou `undefined` si la valeur ou l'attribut est inconnu. */
function attributeOfValue(
  valueId: number,
  referential: CatalogueFilterReferential
): FilterAttribute | undefined {
  const value = referential.values.get(valueId)
  return value ? referential.attributes.get(value.attributeId) : undefined
}

/** Groupe couleur des valeurs cochées : familles d'un côté, nuances de l'autre. */
function colorGroup(known: readonly [number, FilterAttribute][]): ColorFilterGroup | null {
  const idsOf = (slug: string) =>
    known.filter(([, attribute]) => attribute.slug === slug).map(([id]) => id)
  const group = {
    familyIds: idsOf(COLOR_ATTRIBUTE_SLUG),
    shadeIds: idsOf(COLOR_SHADE_ATTRIBUTE_SLUG),
  }
  return group.familyIds.length + group.shadeIds.length > 0 ? group : null
}

/** Un groupe par attribut (hors couleur), dans l'ordre où les attributs apparaissent. */
function valueGroups(known: readonly [number, FilterAttribute][]): AttributeValueGroup[] {
  const others = known.filter(([, attribute]) => !isColorAttribute(attribute.slug))
  const byAttribute = Map.groupBy(others, ([, attribute]) => attribute)
  return [...byAttribute].map(([attribute, entries]) => ({
    slug: attribute.slug,
    mode: attribute.filterMode,
    valueIds: entries.map(([id]) => id),
  }))
}

/** Slugs des attributs oui / non cochés que le référentiel connaît. */
function flagSlugs(ids: readonly number[], referential: CatalogueFilterReferential): string[] {
  return distinctIds(ids).flatMap((id) => {
    const attribute = referential.attributes.get(id)
    return attribute?.type === 'boolean' ? [attribute.slug] : []
  })
}

/**
 * Regroupe les filtres d'attributs à partir du référentiel (ADR 0009) :
 *
 * - les valeurs cochées d'un même attribut forment un groupe, en OU ou en ET
 *   selon le `filter_mode` de l'attribut ;
 * - familles et nuances de couleur forment un seul groupe en OU ;
 * - une valeur absente du référentiel reste une contrainte à part (en ET) : un
 *   identifiant inconnu ne doit jamais élargir les résultats ;
 * - un oui / non coché est désigné par le slug de son attribut.
 */
export function groupAttributeFilters(
  filters: Pick<ProductDirectoryFilters, 'attributeValueIds' | 'attributeFlagIds'>,
  referential: CatalogueFilterReferential
): CatalogueFilterGroups {
  const ids = distinctIds(filters.attributeValueIds)
  const resolved = ids.map((id) => [id, attributeOfValue(id, referential)] as const)
  const known = resolved.filter((entry): entry is [number, FilterAttribute] => Boolean(entry[1]))
  return {
    values: valueGroups(known),
    color: colorGroup(known),
    unknownValueIds: resolved.filter(([, attribute]) => !attribute).map(([id]) => id),
    flagSlugs: flagSlugs(filters.attributeFlagIds, referential),
  }
}

/**
 * Filtres lus dans l'URL, débarrassés de ce que le référentiel ne connaît pas :
 * une tranche dont le slug ne désigne aucun attribut, un oui / non qui ne
 * désigne aucun attribut oui / non. Les valeurs inconnues, elles, sont gardées
 * (`groupAttributeFilters` en fait des contraintes à part).
 */
export function sanitizeAttributeFilters(
  filters: ProductDirectoryFilters,
  referential: CatalogueFilterReferential
): ProductDirectoryFilters {
  const attributes = [...referential.attributes.values()]
  const slugs = new Set(attributes.map((attribute) => attribute.slug))
  const flags = new Set(
    attributes.filter((attribute) => attribute.type === 'boolean').map((attribute) => attribute.id)
  )
  return {
    ...filters,
    attributeRanges: filters.attributeRanges.filter((range) => slugs.has(range.slug)),
    attributeFlagIds: distinctIds(filters.attributeFlagIds).filter((id) => flags.has(id)),
  }
}

/**
 * La catégorie et toutes ses sous-catégories (une catégorie parente les inclut).
 * Une catégorie absente du référentiel est rendue seule ; `null` : aucune.
 */
export function categoryWithDescendants(
  categoryId: number | null,
  categories: ReadonlyMap<number, FilterCategory>
): number[] {
  if (categoryId === null) return []
  const childrenOf = Map.groupBy(categories.values(), (category) => category.parentId)
  const collect = (ids: readonly number[], seen: ReadonlySet<number>): number[] => {
    const fresh = ids.filter((id) => !seen.has(id))
    if (fresh.length === 0) return [...seen]
    const children = fresh.flatMap((id) => (childrenOf.get(id) ?? []).map((child) => child.id))
    return collect(children, new Set([...seen, ...fresh]))
  }
  return collect([categoryId], new Set())
}

/** Zones retenues par chaque case de provenance : « Europe » inclut la France. */
const ORIGIN_ZONE_SCOPE: Record<OriginZone, readonly OriginZone[]> = {
  france: ['france'],
  europe: ['europe', 'france'],
  other: ['other'],
}

/** Zones de provenance réellement filtrées pour les cases cochées, sans doublon. */
export function expandOriginZones(zones: readonly OriginZone[]): OriginZone[] {
  return [...new Set(zones.flatMap((zone) => ORIGIN_ZONE_SCOPE[zone] ?? []))]
}

/**
 * Fenêtre « Nouveautés » en mois à partir du réglage d'environnement : un
 * entier d'au moins 1, sinon la valeur par défaut (6 mois).
 */
export function newProductWindowMonths(raw: number | undefined): number {
  const months = Math.floor(raw ?? Number.NaN)
  return Number.isFinite(months) && months >= 1 ? months : DEFAULT_NEW_PRODUCT_WINDOW_MONTHS
}

/**
 * Seuils de quantité minimum à proposer : la liste fermée, plus le plafond déjà
 * posé quand il n'en fait pas partie (requête interprétée, lien partagé), pour
 * qu'il reste affiché et retirable. Triés par ordre croissant.
 */
export function moqThresholdOptions(
  thresholds: readonly number[],
  current: number | null
): number[] {
  const all = current === null ? thresholds : [...thresholds, current]
  return [...new Set(all)].toSorted((a, b) => a - b)
}
