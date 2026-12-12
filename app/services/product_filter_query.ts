import { DateTime } from 'luxon'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import type { RelationSubQueryBuilderContract } from '@adonisjs/lucid/types/relations'
import type Product from '#models/product'
import type ProductAttribute from '#models/product_attribute'
import {
  CATALOGUE_CEILING_FILTERS,
  type CatalogueCeilingFilter,
  type CatalogueCeilings,
} from '#shared/types/product'
import type {
  AttributeRangeFilter,
  NumericRangeFilter,
  ProductSearchFilter,
} from '#shared/types/search'
import type { AttributeValueGroup, ColorFilterGroup } from '#shared/types/catalogue_filters'

type ProductQuery = ModelQueryBuilderContract<typeof Product>
type ProductAttributeQuery = RelationSubQueryBuilderContract<typeof ProductAttribute>

/**
 * **Le** constructeur de requête PostgreSQL des filtres du catalogue (ADR 0009) :
 * il rend en SQL le même filtre résolu (`ProductSearchFilter`, construit par
 * `toEngineFilter`) que `buildProductFilter` rend pour Meilisearch — mêmes
 * prédicats, mêmes résultats. Sert la navigation sans terme
 * (`ProductCatalogueService`) et le recontrôle des produits renvoyés par le
 * moteur (`ProductSearchService.reload`).
 *
 * Étapes d'orchestration d'une requête Lucid (effets sur `query`) : elles vivent
 * ici, pas dans `shared/helpers/`.
 */
export function applyProductFilter(query: ProductQuery, filter: ProductSearchFilter): void {
  applyIdRestriction(query, filter.ids)
  whereInIfAny(query, 'categoryId', filter.categoryIds)
  whereInIfAny(query, 'supplierId', filter.supplierIds)
  whereInIfAny(query, 'originZone', filter.originZones)
  whereInIfAny(query, 'stockStatus', filter.stockStatuses)
  applyAttributeFilters(query, filter)
  // Labels de conformité : ET, une sous-requête par label.
  ;(filter.certificationIds ?? []).forEach((id) =>
    query.whereHas('certifications', (labels) => labels.where('certifications.id', id))
  )
  applyPrice(query, filter)
  applyProductCeilings(query, {
    priceMax: filter.priceMax ?? null,
    moqMax: filter.moqMax ?? null,
    leadTimeMax: filter.leadTimeMax ?? null,
  })
  applyReleasedAfter(query, filter.releasedAfter)
  if (filter.isEco) query.where('isEco', true)
}

/** Restriction à une liste de produits ; une liste vide ne renvoie rien. */
function applyIdRestriction(query: ProductQuery, ids: readonly number[] | undefined): void {
  if (!ids) return
  if (ids.length === 0) query.whereRaw('1 = 0')
  else query.whereIn('products.id', [...ids])
}

/** `column IN (values)` ; rien pour une liste vide ou absente. */
function whereInIfAny(
  query: ProductQuery,
  column: string,
  values: readonly (number | string)[] | undefined
): void {
  if (values && values.length > 0) query.whereIn(column, [...values])
}

/** Critères d'attributs : groupes, couleur, valeurs hors référentiel, oui / non, tranches. */
function applyAttributeFilters(query: ProductQuery, filter: ProductSearchFilter): void {
  ;(filter.attributeGroups ?? []).forEach((group) => applyValueGroup(query, group))
  applyColor(query, filter.color)
  ;(filter.attributeValueIds ?? []).forEach((id) => whereCarriesValues(query, [id]))
  ;(filter.attributeFlags ?? []).forEach((slug) => applyFlag(query, slug))
  applyAttributeRanges(query, filter.attributeRanges ?? [])
}

/** Le produit porte l'une de ces valeurs (une sous-requête `IN`). */
function whereCarriesValues(query: ProductQuery, valueIds: readonly number[]): void {
  query.whereHas('productAttributes', (rows) => rows.whereIn('attributeValueId', [...valueIds]))
}

/**
 * Valeurs cochées d'un attribut : une sous-requête `IN (ids)` en OU, une
 * sous-requête par valeur en ET.
 */
function applyValueGroup(query: ProductQuery, group: AttributeValueGroup): void {
  if (group.valueIds.length === 0) return
  if (group.mode === 'all') group.valueIds.forEach((id) => whereCarriesValues(query, [id]))
  else whereCarriesValues(query, group.valueIds)
}

/**
 * Couleur : le produit porte l'une des familles ou nuances cochées, ou une
 * nuance dont la famille (`parent_value_id`) est cochée.
 */
function applyColor(query: ProductQuery, color: ColorFilterGroup | null | undefined): void {
  if (!color) return
  const listed = [...color.familyIds, ...color.shadeIds]
  if (listed.length === 0) return
  query.whereHas('productAttributes', (rows) =>
    rows.where((either) => {
      either.whereIn('attributeValueId', listed)
      if (color.familyIds.length === 0) return
      either.orWhereHas('attributeValue', (value) =>
        value.whereIn('parentValueId', color.familyIds)
      )
    })
  )
}

/** Oui / non : le produit porte « oui » (`value_boolean = true`) pour cet attribut. */
function applyFlag(query: ProductQuery, slug: string): void {
  query.whereHas('productAttributes', (rows) =>
    whereAttributeSlug(rows, slug).where('valueBoolean', true)
  )
}

function whereAttributeSlug(rows: ProductAttributeQuery, slug: string): ProductAttributeQuery {
  return rows.whereHas('attribute', (attribute) => attribute.where('slug', slug))
}

/** Prix : tranches cochées (OU) et prix minimum, borne incluse. */
function applyPrice(query: ProductQuery, filter: ProductSearchFilter): void {
  applyColumnRanges(query, filter.priceRanges ?? [])
  if (typeof filter.priceFrom === 'number') query.where('priceMin', '>=', filter.priceFrom)
}

/** Nouveautés : sorti depuis le seuil (timestamp Unix, comparé à la date de sortie). */
function applyReleasedAfter(query: ProductQuery, releasedAfter: number | null | undefined): void {
  if (typeof releasedAfter !== 'number') return
  query.where('releasedAt', '>=', DateTime.fromSeconds(releasedAfter).toSQLDate()!)
}

/** Colonne du produit bornée par chaque plafond libre. */
const CEILING_COLUMNS: Record<CatalogueCeilingFilter, string> = {
  priceMax: 'priceMin',
  moqMax: 'minQuantity',
  leadTimeMax: 'leadTimeDays',
}

/**
 * Plafonds libres (prix du premier palier, MOQ, délai de production), bornes
 * incluses — mêmes résultats que `ceilingClauses` côté moteur : une colonne
 * `NULL` ne passe pas la comparaison, le produit est écarté.
 */
export function applyProductCeilings(query: ProductQuery, ceilings: CatalogueCeilings): void {
  CATALOGUE_CEILING_FILTERS.forEach((key) => {
    const value = ceilings[key]
    if (value !== null) query.where(CEILING_COLUMNS[key], '<=', value)
  })
}

/** Une tranche n'a de sens qu'avec au moins une borne. */
const isBounded = (range: NumericRangeFilter) => range.min !== null || range.max !== null

/** Tranches de prix `[min, max[` : OU entre tranches, groupé en un bloc. */
function applyColumnRanges(query: ProductQuery, ranges: readonly NumericRangeFilter[]): void {
  const bounded = ranges.filter(isBounded)
  if (bounded.length === 0) return
  query.where((group) => {
    bounded.forEach((range) =>
      group.orWhere((clause) => {
        if (range.min !== null) clause.where('priceMin', '>=', range.min)
        if (range.max !== null) clause.where('priceMin', '<', range.max)
      })
    )
  })
}

/**
 * Tranches d'attributs numériques : OU entre les tranches d'un même attribut, ET
 * entre attributs — une sous-requête par slug sur `value_number`.
 */
function applyAttributeRanges(query: ProductQuery, ranges: readonly AttributeRangeFilter[]): void {
  const bySlug = Map.groupBy(ranges.filter(isBounded), (range) => range.slug)
  bySlug.forEach((entries, slug) =>
    query.whereHas('productAttributes', (rows) =>
      whereAttributeSlug(rows, slug).where((group) => whereNumberInRanges(group, entries))
    )
  )
}

function whereNumberInRanges(
  group: ProductAttributeQuery,
  ranges: readonly AttributeRangeFilter[]
): void {
  ranges.forEach((range) =>
    group.orWhere((clause) => {
      clause.whereNotNull('valueNumber')
      if (range.min !== null) clause.where('valueNumber', '>=', range.min)
      if (range.max !== null) clause.where('valueNumber', '<', range.max)
    })
  )
}
