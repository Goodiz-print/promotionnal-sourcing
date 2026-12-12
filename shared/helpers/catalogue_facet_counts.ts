import { attributeFacetKey } from './catalogue_engine_filter.js'
import {
  categoryWithDescendants,
  expandOriginZones,
  isColorAttribute,
} from './catalogue_filters.js'
import { sumRangeCount } from './numeric_ranges.js'
import {
  COMMON_FILTER_ATTRIBUTE_SLUGS,
  type CatalogueFilterGroups,
  type CategoryFacetCountsType,
  type CountedFacet,
  type FacetAttributeSource,
  type FacetCountCall,
  type FilterCategory,
} from '../types/catalogue_filters.js'
import type { CategoryFacetBarType, CategoryFacetType } from '../types/category.js'
import {
  MOQ_THRESHOLDS,
  ORIGIN_ZONES,
  PRICE_BUCKETS,
  type CatalogueEnumFacetsType,
  type CatalogueNumericFacetsType,
  type ProductDirectoryFilters,
} from '../types/product.js'
import {
  CATEGORY_FACET_FIELD,
  CERTIFICATION_FACET_FIELD,
  FLAG_FACET_VALUE,
  MOQ_FACET_FIELD,
  ORIGIN_FACET_FIELD,
  PRICE_FACET_FIELD,
  SUPPLIER_FACET_FIELD,
  facetField,
  type FacetDistribution,
} from '../types/search.js'

/**
 * Compteurs des facettes du catalogue (ADR 0009) : quelles facettes compter,
 * en combien d'appels au moteur, et la mise en forme des distributions rendues.
 * Calcul pur : `CatalogueFacetCountService` fait les appels.
 */

/** Facettes transverses : toujours comptées, avec ou sans catégorie. */
function transverseFacets(filters: ProductDirectoryFilters): CountedFacet[] {
  const priced =
    filters.priceBuckets.length > 0 || filters.priceFrom !== null || filters.priceMax !== null
  return [
    {
      key: 'category',
      fields: [CATEGORY_FACET_FIELD],
      hasOwnSelection: filters.categoryId !== null,
    },
    {
      key: 'origin',
      fields: [ORIGIN_FACET_FIELD],
      hasOwnSelection: filters.originZones.length > 0,
    },
    { key: 'price', fields: [PRICE_FACET_FIELD], hasOwnSelection: priced },
    { key: 'moq', fields: [MOQ_FACET_FIELD], hasOwnSelection: filters.moqMax !== null },
    {
      key: 'supplier',
      fields: [SUPPLIER_FACET_FIELD],
      hasOwnSelection: filters.supplierIds.length > 0,
    },
    // Certifications : en ET, donc comptées avec leur propre sélection.
    { key: null, fields: [CERTIFICATION_FACET_FIELD], hasOwnSelection: false },
  ]
}

/** Facette d'un attribut : à part si elle est en OU et porte une sélection. */
function attributeFacet(
  slug: string,
  filters: ProductDirectoryFilters,
  groups: CatalogueFilterGroups
): CountedFacet {
  const anyValues = groups.values.some((group) => group.slug === slug && group.mode === 'any')
  const ranges = filters.attributeRanges.some((range) => range.slug === slug)
  return {
    key: attributeFacetKey(slug),
    fields: [facetField(slug)],
    hasOwnSelection: anyValues || ranges,
  }
}

/** Les deux niveaux de la couleur : une seule facette, deux champs d'index. */
function colorFacet(slugs: readonly string[], groups: CatalogueFilterGroups): CountedFacet[] {
  const fields = slugs.filter(isColorAttribute).map(facetField)
  return fields.length > 0 ? [{ key: 'color', fields, hasOwnSelection: groups.color !== null }] : []
}

/**
 * Facettes à compter pour ces filtres : les transverses (catégorie, provenance,
 * prix, quantité minimum, fournisseur, certifications), la couleur, puis un
 * attribut par slug demandé. Le stock, masqué à l'écran, n'est pas compté.
 */
export function countedFacets(
  filters: ProductDirectoryFilters,
  groups: CatalogueFilterGroups,
  attributeSlugs: readonly string[]
): CountedFacet[] {
  const slugs = [...new Set(attributeSlugs)]
  const attributes = slugs
    .filter((slug) => !isColorAttribute(slug))
    .map((slug) => attributeFacet(slug, filters, groups))
  return [...transverseFacets(filters), ...colorFacet(slugs, groups), ...attributes]
}

/**
 * Appels au moteur pour ces facettes : **un appel groupé** (tous les filtres)
 * pour celles qui n'ont pas de sélection en OU, puis **un appel par facette en
 * OU filtrée**, sans sa propre sélection — ses autres options gardent ainsi un
 * compteur. Une facette en ET se compte avec sa sélection, dans l'appel groupé.
 */
export function facetCountCalls(facets: readonly CountedFacet[]): FacetCountCall[] {
  const grouped = facets.filter((facet) => !facet.hasOwnSelection).flatMap((facet) => facet.fields)
  const own = facets
    .filter((facet) => facet.hasOwnSelection)
    .map((facet) => ({ excluded: facet.key, fields: facet.fields }))
  return [...(grouped.length > 0 ? [{ excluded: null, fields: grouped }] : []), ...own]
}

/** Nombre lu dans une distribution, ou `null` sans compteurs. */
const countOf = (counts: Record<string, number> | null, key: string | number) =>
  counts ? (counts[String(key)] ?? 0) : null

/** Un attribut filtrable et ses compteurs (valeurs, tranches, « oui »). */
function attributeWithCounts(
  attribute: FacetAttributeSource,
  distribution: FacetDistribution | null
): CategoryFacetType {
  const counts = distribution ? (distribution[facetField(attribute.slug)] ?? {}) : null
  return {
    attributeId: attribute.attributeId,
    slug: attribute.slug,
    name: attribute.name,
    type: attribute.type,
    unit: attribute.unit,
    position: attribute.position,
    isDefaultVisible: attribute.isDefaultVisible,
    isMultiple: attribute.isMultiple,
    filterMode: attribute.filterMode,
    flagCount: attribute.type === 'boolean' ? countOf(counts, FLAG_FACET_VALUE) : null,
    values: attribute.values.map((value) => ({ ...value, count: countOf(counts, value.id) })),
    ranges: attribute.ranges.map((range) => ({
      ...range,
      count: counts ? sumRangeCount(counts, range.minValue, range.maxValue) : null,
    })),
  }
}

/**
 * Barre de filtres d'attributs prête pour l'écran. `distribution` `null` :
 * moteur indisponible, tous les compteurs valent `null`.
 */
export function attributeFacetBar(
  attributes: readonly FacetAttributeSource[],
  distribution: FacetDistribution | null
): CategoryFacetBarType {
  return {
    attributes: attributes.map((attribute) => attributeWithCounts(attribute, distribution)),
    hasCounts: distribution !== null && attributes.length > 0,
  }
}

/** Tranches de prix et seuils de quantité minimum, avec leurs compteurs. */
export function numericFacets(distribution: FacetDistribution | null): CatalogueNumericFacetsType {
  const prices = distribution ? (distribution[PRICE_FACET_FIELD] ?? {}) : null
  const quantities = distribution ? (distribution[MOQ_FACET_FIELD] ?? {}) : null
  return {
    price: {
      buckets: PRICE_BUCKETS.map((bucket, index) => ({
        index,
        minValue: bucket.minValue,
        maxValue: bucket.maxValue,
        count: prices ? sumRangeCount(prices, bucket.minValue, bucket.maxValue) : null,
      })),
      hasCounts: prices !== null,
    },
    moq: {
      // Seuil « ≤ N », borne incluse : produits dont le MOQ est < N + 1.
      thresholds: MOQ_THRESHOLDS.map((value) => ({
        value,
        count: quantities ? sumRangeCount(quantities, null, value + 1) : null,
      })),
      hasCounts: quantities !== null,
    },
  }
}

/**
 * Compteurs de provenance par case, et stock **non compté** (facette masquée).
 * Une origine inconnue n'est sous aucune case.
 */
export function enumFacets(distribution: FacetDistribution | null): CatalogueEnumFacetsType {
  const none = { counts: {}, hasCounts: false }
  if (!distribution) return { origin: none, stock: none }
  const zones = distribution[ORIGIN_FACET_FIELD] ?? {}
  const counts = Object.fromEntries(
    ORIGIN_ZONES.map((zone) => [
      zone,
      // « Europe » compte aussi la France, comme le filtre (`expandOriginZones`).
      expandOriginZones([zone]).reduce((total, counted) => total + (zones[counted] ?? 0), 0),
    ])
  )
  return { origin: { counts, hasCounts: true }, stock: none }
}

/**
 * Compteurs de l'arbre des catégories : la distribution de `categoryId` sommée
 * par parent (une catégorie compte ses produits et ceux de ses sous-catégories).
 * Seules les catégories qui ont au moins un produit sont rendues.
 */
export function categoryTreeCounts(
  distribution: FacetDistribution | null,
  categories: ReadonlyMap<number, FilterCategory>
): CategoryFacetCountsType {
  if (!distribution) return { counts: {}, hasCounts: false }
  const own = distribution[CATEGORY_FACET_FIELD] ?? {}
  const entries = [...categories.keys()].map((id) => {
    const total = categoryWithDescendants(id, categories).reduce(
      (sum, member) => sum + (own[String(member)] ?? 0),
      0
    )
    return [String(id), total] as const
  })
  return { counts: Object.fromEntries(entries.filter(([, total]) => total > 0)), hasCounts: true }
}

/**
 * Attributs communs (couleur, matière) présents dans le référentiel, dans
 * l'ordre d'affichage, chacun avec ses valeurs triées par `position` puis par
 * identifiant.
 */
export function commonFilterAttributes<
  A extends { id: number; slug: string },
  V extends { id: number; attributeId: number; position: number },
>(attributes: readonly A[], values: readonly V[]): { attribute: A; values: V[] }[] {
  return COMMON_FILTER_ATTRIBUTE_SLUGS.flatMap((slug) => {
    const attribute = attributes.find((candidate) => candidate.slug === slug)
    if (!attribute) return []
    const own = values
      .filter((value) => value.attributeId === attribute.id)
      .toSorted((a, b) => a.position - b.position || a.id - b.id)
    return [{ attribute, values: own }]
  })
}
