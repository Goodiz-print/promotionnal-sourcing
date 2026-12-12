import type { CategoryFacetType, CategoryType } from '../types/category.js'
import {
  COMMON_FILTER_ATTRIBUTE_SLUGS,
  COMMON_FILTER_REGISTRY,
  type CatalogueBarLayout,
  type CategoryTreeBranch,
  type CategoryTreeInput,
  type CategoryTreeLeaf,
  type CommonFilterDefinition,
  type CommonFilterKey,
  type CommonFilterVisibility,
  type FacetControl,
  type FacetOptionState,
  type NumericBounds,
} from '../types/catalogue_filters.js'
import type {
  AttributeRangeSelectionType,
  MoqThresholdType,
  ProductDirectoryFilters,
} from '../types/product.js'
import { moqThresholdOptions } from './catalogue_filters.js'

/**
 * Mise en page de la barre de filtres du catalogue côté acheteur (ADR 0009,
 * `docs/catalogue-filters.md`, incrément 4) : fonctions pures, sans Vue.
 */

/** Filtres communs d'une visibilité donnée, dans l'ordre du registre. */
export function commonFilterKeys(
  visibility: CommonFilterVisibility,
  registry: readonly CommonFilterDefinition[] = COMMON_FILTER_REGISTRY
): CommonFilterKey[] {
  return registry.filter((filter) => filter.visibility === visibility).map((filter) => filter.key)
}

/**
 * Une option de facette s'affiche-t-elle ? Avec des compteurs, une option sans
 * produit est masquée, sauf si elle est cochée (elle doit rester décochable).
 * Sans compteur (moteur éteint), tout s'affiche.
 */
export function isFacetOptionVisible({ count, selected, hasCounts }: FacetOptionState): boolean {
  return !hasCounts || count === null || count > 0 || selected
}

const isCommonAttribute = (attribute: CategoryFacetType) =>
  COMMON_FILTER_ATTRIBUTE_SLUGS.includes(attribute.slug)

/**
 * Répartit les attributs de la barre. Couleur, nuance et matière peuvent
 * arriver deux fois quand une catégorie est choisie (liens de la catégorie et
 * attributs communs) : ils ne sont gardés **qu'une fois**, parmi les filtres
 * communs — la version commune l'emporte, celle de la catégorie sert de repli.
 * Les autres attributs de la catégorie gardent l'ordre reçu, séparés selon
 * « affiché par défaut ».
 */
export function layoutBarAttributes(
  category: readonly CategoryFacetType[],
  common: readonly CategoryFacetType[]
): CatalogueBarLayout {
  const shared = [...category.filter(isCommonAttribute), ...common.filter(isCommonAttribute)]
  const own = category.filter((attribute) => !isCommonAttribute(attribute))
  return {
    common: Object.fromEntries(shared.map((attribute) => [attribute.slug, attribute])),
    categoryDefault: own.filter((attribute) => attribute.isDefaultVisible),
    categoryMore: own.filter((attribute) => !attribute.isDefaultVisible),
  }
}

/**
 * Un contrôle par type : une case « Oui » pour un oui / non, deux champs min et
 * max pour un nombre sans tranches, des cases (valeurs ou tranches) sinon.
 */
export function facetControl(attribute: Pick<CategoryFacetType, 'type' | 'ranges'>): FacetControl {
  if (attribute.type === 'boolean') return 'flag'
  if (attribute.type === 'number' && attribute.ranges.length === 0) return 'bounds'
  return 'options'
}

/** Nombre de sélections posées sur ces attributs (valeurs, oui / non, tranches). */
export function countAttributeSelections(
  attributes: readonly CategoryFacetType[],
  filters: Pick<
    ProductDirectoryFilters,
    'attributeValueIds' | 'attributeFlagIds' | 'attributeRanges'
  >
): number {
  const valueIds = new Set(attributes.flatMap((attribute) => attribute.values.map(({ id }) => id)))
  const attributeIds = new Set(attributes.map((attribute) => attribute.attributeId))
  const slugs = new Set(attributes.map((attribute) => attribute.slug))
  return (
    filters.attributeValueIds.filter((id) => valueIds.has(id)).length +
    filters.attributeFlagIds.filter((id) => attributeIds.has(id)).length +
    filters.attributeRanges.filter((range) => slugs.has(range.slug)).length
  )
}

/** Sélections d'un filtre commun qui ne lit pas d'attribut. */
const COMMON_FILTER_SELECTIONS: Partial<
  Record<CommonFilterKey, (filters: ProductDirectoryFilters) => number>
> = {
  origin: (filters) => filters.originZones.length,
  eco: (filters) => Number(filters.ecoOnly),
  supplier: (filters) => filters.supplierIds.length,
  certifications: (filters) => filters.certificationIds.length,
  newOnly: (filters) => Number(filters.newOnly),
  stock: (filters) => filters.stockStatuses.length,
}

/**
 * Nombre de filtres posés sous « plus de filtres » : les filtres communs qui y
 * sont rangés, et les attributs de la catégorie non affichés par défaut. Sert
 * à déplier le bloc quand il contient une sélection, et à l'annoncer.
 */
export function countMoreFilters(
  filters: ProductDirectoryFilters,
  moreAttributes: readonly CategoryFacetType[],
  registry: readonly CommonFilterDefinition[] = COMMON_FILTER_REGISTRY
): number {
  const common = commonFilterKeys('more', registry).reduce(
    (total, key) => total + (COMMON_FILTER_SELECTIONS[key]?.(filters) ?? 0),
    0
  )
  return common + countAttributeSelections(moreAttributes, filters)
}

/**
 * Seuils de quantité minimum à proposer, avec leurs compteurs : la liste
 * fermée, plus le plafond déjà posé quand il n'en fait pas partie (requête
 * interprétée, lien partagé) — sans compteur, mais visible et retirable.
 */
export function moqThresholdChoices(
  thresholds: readonly MoqThresholdType[],
  current: number | null
): MoqThresholdType[] {
  const counts = new Map(thresholds.map((threshold) => [threshold.value, threshold.count]))
  const values = moqThresholdOptions([...counts.keys()], current)
  return values.map((value) => ({ value, count: counts.get(value) ?? null }))
}

/** Compteur d'une catégorie : `null` sans compteurs, 0 quand elle n'y figure pas. */
function categoryCount(id: number, counts: CategoryTreeInput['counts']): number | null {
  return counts?.hasCounts ? (counts.counts[String(id)] ?? 0) : null
}

/**
 * Identifiant de la catégorie de premier niveau à déplier : la catégorie choisie
 * si elle est de premier niveau, sinon son parent. `null` sans sélection.
 */
export function expandedCategoryId(
  categories: readonly CategoryType[],
  selectedId: number | null
): number | null {
  const selected = categories.find((category) => category.id === selectedId)
  if (!selected) return null
  const hasParent = categories.some((category) => category.id === selected.parentId)
  return hasParent ? selected.parentId : selected.id
}

/**
 * Arbre catégorie > sous-catégorie de la barre, dans l'ordre reçu. Une
 * catégorie dont le parent est absent de la liste est traitée comme une racine.
 * Avec des compteurs, une catégorie sans produit est masquée — sauf la
 * catégorie choisie et son parent, qui doivent rester visibles.
 */
export function buildCategoryTree(input: CategoryTreeInput): CategoryTreeBranch[] {
  const { categories, counts, selectedId } = input
  const ids = new Set(categories.map((category) => category.id))
  const pinned = new Set([selectedId, expandedCategoryId(categories, selectedId)])
  const leaf = (category: CategoryType): CategoryTreeLeaf => ({
    id: category.id,
    label: category.name ?? category.slug,
    count: categoryCount(category.id, counts),
  })
  const shown = (entry: CategoryTreeLeaf) =>
    isFacetOptionVisible({
      count: entry.count,
      selected: pinned.has(entry.id),
      hasCounts: counts?.hasCounts ?? false,
    })
  const isRoot = (category: CategoryType) =>
    category.parentId === null || !ids.has(category.parentId)
  const childrenOf = Map.groupBy(
    categories.filter((category) => !isRoot(category)),
    (category) => category.parentId
  )
  return categories
    .filter(isRoot)
    .map((root) => ({
      ...leaf(root),
      children: (childrenOf.get(root.id) ?? []).map(leaf).filter(shown),
    }))
    .filter(shown)
}

/** Nombre fini, sinon `null` (champ vide, saisie invalide). */
function finiteOrNull(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null
}

/**
 * Bornes saisies dans deux champs min et max, remises en ordre : une saisie
 * invalide ouvre la borne, et un minimum supérieur au maximum les échange.
 */
export function normalizeBounds(min: number | null, max: number | null): NumericBounds {
  const bounds = { min: finiteOrNull(min), max: finiteOrNull(max) }
  const inverted = bounds.min !== null && bounds.max !== null && bounds.min > bounds.max
  return inverted ? { min: bounds.max, max: bounds.min } : bounds
}

/** Intervalle libre posé sur un attribut numérique (sa première tranche), sinon ouvert. */
export function attributeBounds(
  ranges: readonly AttributeRangeSelectionType[],
  slug: string
): NumericBounds {
  const range = ranges.find((candidate) => candidate.slug === slug)
  return { min: range?.minValue ?? null, max: range?.maxValue ?? null }
}

/**
 * Tranches d'attributs où l'intervalle libre de `slug` remplace ses tranches
 * précédentes : un seul intervalle par attribut, aucun quand les deux bornes
 * sont ouvertes.
 */
export function withAttributeBounds(
  ranges: readonly AttributeRangeSelectionType[],
  slug: string,
  bounds: NumericBounds
): AttributeRangeSelectionType[] {
  const others = ranges.filter((range) => range.slug !== slug)
  const isOpen = bounds.min === null && bounds.max === null
  return isOpen ? others : [...others, { slug, minValue: bounds.min, maxValue: bounds.max }]
}
