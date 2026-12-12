import { EMPTY_CATALOGUE_FILTERS } from './catalogue_filters.js'
import {
  CATALOGUE_CEILING_FILTERS,
  type CatalogueCeilingFilter,
  type ProductDirectoryFilters,
} from '../types/product.js'
import { SEARCH_RELAXATION_LIMIT, type RelaxationVariant } from '../types/search_fallback.js'
import type {
  SearchChipKind,
  SearchFilterChipType,
  SearchFilterLabels,
} from '../types/search_interpretation.js'

/** Base factice : seuls le chemin et la query string des URL relatives nous intéressent. */
const BASE = 'http://local'

/** Paramètre de pagination : remis à zéro quand un filtre change. */
const PAGE_PARAM = 'page'

/** Facettes d'attributs, propres à une catégorie : elles partent avec elle. */
const CATEGORY_DEPENDENT_PARAMS = ['attributeValueIds', 'attributeFlagIds', 'attributeRanges']

/** Paramètres gardés par « retirer tous les filtres » : le terme et le tri. */
const KEPT_WITHOUT_FILTERS = ['search', 'sort']

/** Filtres à liste d'identifiants qui donnent une pastille par valeur, et leurs libellés. */
const ID_LIST_CHIPS = [
  { key: 'attributeValueIds', kind: 'attributeValue', labels: 'attributeValues' },
  { key: 'attributeFlagIds', kind: 'attributeFlag', labels: 'attributeFlags' },
  { key: 'certificationIds', kind: 'certification', labels: 'certifications' },
  { key: 'supplierIds', kind: 'supplier', labels: 'suppliers' },
] as const

type ChipSource = Pick<SearchFilterChipType, 'kind' | 'param'> & Partial<SearchFilterChipType>

const chip = (source: ChipSource): SearchFilterChipType => ({
  value: null,
  label: null,
  amount: null,
  ...source,
})

/** Bornes libres qui donnent une pastille : le prix minimum, puis les plafonds. */
const BOUND_CHIPS: readonly ('priceFrom' | CatalogueCeilingFilter)[] = [
  'priceFrom',
  ...CATALOGUE_CEILING_FILTERS,
]

function boundChips(filters: ProductDirectoryFilters): SearchFilterChipType[] {
  return BOUND_CHIPS.flatMap((key) => {
    const amount = filters[key]
    return amount === null ? [] : [chip({ kind: key, param: key, amount })]
  })
}

function idListChips(
  filters: ProductDirectoryFilters,
  labels: SearchFilterLabels
): SearchFilterChipType[] {
  return ID_LIST_CHIPS.flatMap(({ key, kind, labels: source }) =>
    filters[key].map((id) =>
      chip({ kind, param: key, value: String(id), label: labels[source][id] ?? null })
    )
  )
}

/**
 * Pastilles des filtres actifs montrées dans la barre de recherche : catégorie,
 * bornes libres (prix minimum, plafonds de prix, de MOQ et de délai),
 * provenance, valeurs d'attribut, attributs oui / non, certifications,
 * fournisseurs, éco-responsable — les filtres qu'une requête en langage naturel
 * peut poser, et ceux cochés à la main dans la barre. Un identifiant sans
 * libellé (entité supprimée) garde sa pastille, pour rester retirable.
 */
export function buildFilterChips(
  filters: ProductDirectoryFilters,
  labels: SearchFilterLabels
): SearchFilterChipType[] {
  const category =
    filters.categoryId === null
      ? []
      : [
          chip({
            kind: 'category',
            param: 'categoryId',
            label: labels.categories[filters.categoryId] ?? null,
          }),
        ]
  const zones = filters.originZones.map((zone) =>
    chip({ kind: 'originZone', param: 'originZones', value: zone })
  )
  const eco = filters.ecoOnly ? [chip({ kind: 'eco', param: 'ecoOnly' })] : []

  return [...category, ...boundChips(filters), ...zones, ...idListChips(filters, labels), ...eco]
}

/** Remise à zéro d'un filtre scalaire, par type de pastille. */
const SCALAR_RESETS: Partial<Record<SearchChipKind, Partial<ProductDirectoryFilters>>> = {
  // Les facettes d'attributs dépendent de la catégorie : elles partent avec elle.
  category: { categoryId: null, attributeValueIds: [], attributeFlagIds: [], attributeRanges: [] },
  priceFrom: { priceFrom: null },
  priceMax: { priceMax: null },
  moqMax: { moqMax: null },
  leadTimeMax: { leadTimeMax: null },
  eco: { ecoOnly: false },
}

/** Filtres sans celui que désigne la pastille. */
export function withoutChip(
  filters: ProductDirectoryFilters,
  removed: SearchFilterChipType
): ProductDirectoryFilters {
  const reset = SCALAR_RESETS[removed.kind]
  if (reset) return { ...filters, ...reset }
  if (removed.kind === 'originZone') {
    return { ...filters, originZones: filters.originZones.filter((zone) => zone !== removed.value) }
  }
  const list = ID_LIST_CHIPS.find((candidate) => candidate.kind === removed.kind)
  if (!list) return filters
  return { ...filters, [list.key]: filters[list.key].filter((id) => String(id) !== removed.value) }
}

/**
 * Variantes à essayer quand une recherche ne trouve rien : une par pastille
 * (ce filtre retiré), bornées à `SEARCH_RELAXATION_LIMIT`, puis « sans aucun
 * filtre » (`chip` `null`) dès que plusieurs filtres sont posés ou qu'un filtre
 * actif n'a pas de pastille. Le terme cherché est toujours gardé.
 */
export function relaxationVariants(
  filters: ProductDirectoryFilters,
  chips: SearchFilterChipType[],
  activeFilters: number
): RelaxationVariant[] {
  const single = chips
    .slice(0, SEARCH_RELAXATION_LIMIT)
    .map((removed) => ({ chip: removed, filters: withoutChip(filters, removed) }))
  const all =
    activeFilters > 1 || activeFilters > chips.length
      ? [{ chip: null, filters: { ...EMPTY_CATALOGUE_FILTERS, search: filters.search } }]
      : []
  return [...single, ...all]
}

/** Chemin + query string d'une URL de travail. */
function relative(url: URL): string {
  const query = url.searchParams.toString()
  return query ? `${url.pathname}?${query}` : url.pathname
}

/**
 * Nom d'un paramètre sans son suffixe de tableau : les listes arrivent sous
 * trois formes selon qui a écrit l'URL — `originZones=a&originZones=b`,
 * `originZones[]=a` (visite Inertia) ou `originZones[0]=a` (redirection du
 * serveur). Toutes désignent le même filtre.
 */
export function baseParamName(key: string): string {
  return key.replace(/\[[^\]]*\]$/, '')
}

/** Retire toutes les formes (`x`, `x[]`, `x[0]`) des paramètres nommés. */
function deleteParams(url: URL, names: readonly string[]): void {
  const keys = [...new Set(url.searchParams.keys())].filter((key) =>
    names.includes(baseParamName(key))
  )
  keys.forEach((key) => url.searchParams.delete(key))
}

/**
 * URL du catalogue sans le filtre de cette pastille : le paramètre entier, ou la
 * seule valeur concernée d'un paramètre répété (quelle que soit sa forme, cf.
 * `baseParamName` ; les valeurs gardées sont réécrites en paramètre répété). La
 * page repart de 1. Retirer la catégorie retire aussi les facettes d'attributs
 * qui en dépendent.
 */
export function catalogueUrlWithoutChip(currentUrl: string, removed: SearchFilterChipType): string {
  const url = new URL(currentUrl, BASE)
  const kept = [...url.searchParams.entries()]
    .filter(([key, value]) => baseParamName(key) === removed.param && value !== removed.value)
    .map(([, value]) => value)

  const dependents = removed.kind === 'category' ? CATEGORY_DEPENDENT_PARAMS : []
  deleteParams(url, [PAGE_PARAM, removed.param, ...dependents])
  if (removed.value !== null) kept.forEach((value) => url.searchParams.append(removed.param, value))
  return relative(url)
}

/** URL du catalogue sans aucun filtre : seuls le terme et le tri sont gardés. */
export function catalogueUrlWithoutFilters(currentUrl: string): string {
  const url = new URL(currentUrl, BASE)
  const dropped = [...new Set(url.searchParams.keys())].filter(
    (key) => !KEPT_WITHOUT_FILTERS.includes(key)
  )
  dropped.forEach((key) => url.searchParams.delete(key))
  return relative(url)
}
