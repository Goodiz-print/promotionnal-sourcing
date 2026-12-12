import { toArray } from './collections.js'
import { parseImageSearchId } from './image_search.js'
import { IMAGE_SEARCH_PARAM } from '../types/image_search.js'
import {
  CATALOGUE_CEILING_MAX,
  ORIGIN_ZONES,
  PRICE_BUCKETS,
  PRODUCT_STOCK_STATUSES,
  type AttributeRangeSelectionType,
  type NumericBucket,
  type OriginZone,
  type ProductDirectoryFilters,
  type ProductStockStatus,
} from '../types/product.js'
import { SEARCH_EXPANDED_FROM_PARAM } from '../types/search_interpretation.js'
import {
  DEFAULT_PRODUCT_SEARCH_SORT,
  PRODUCT_SEARCH_SORTS,
  SEARCH_MAX_QUERY_LENGTH,
  type ProductSearchSort,
} from '../types/search.js'

/**
 * Lecture **tolérante** de la query string du catalogue : une URL partagée ou
 * mise en favori ne doit jamais renvoyer une erreur de validation. Toute valeur
 * inconnue, malformée ou hors bornes est ignorée, le reste de la recherche est
 * servi. Le serveur ne fait jamais confiance à la query string : identifiants
 * entiers positifs, littéraux d'enums fermés, index dans des listes partagées.
 */
type QueryString = Record<string, unknown>

/** Terme de recherche : espaces retirés, longueur bornée ; vide → `null`. */
export function parseSearchTerm(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const term = raw.trim().slice(0, SEARCH_MAX_QUERY_LENGTH).trim()
  return term || null
}

/**
 * Plus grand identifiant possible : les clés primaires sont des entiers 32 bits
 * de PostgreSQL. Au-delà, la valeur ne désigne rien et ferait échouer toute
 * requête qui la compare à une colonne `integer`.
 */
export const MAX_ENTITY_ID = 2_147_483_647

/**
 * Nombre d'identifiants lus par filtre de liste. Aucun écran n'en pose autant :
 * au-delà, les suivants sont ignorés, pour borner la taille des requêtes qu'une
 * URL forgée peut provoquer.
 */
export const MAX_FILTER_IDS = 100

/**
 * Paramètre répété ou unique d'identifiants → entiers strictement positifs, dans
 * les bornes d'une clé primaire (`MAX_ENTITY_ID`), `MAX_FILTER_IDS` au plus.
 */
export function parsePositiveIds(raw: unknown): number[] {
  return toArray(raw)
    .map((value) => Number.parseInt(String(value), 10))
    .filter((value) => Number.isInteger(value) && value > 0 && value <= MAX_ENTITY_ID)
    .slice(0, MAX_FILTER_IDS)
}

/** Paramètre répété ou unique → valeurs appartenant à l'enum fermé `allowed`. */
export function parseEnumValues<T extends string>(raw: unknown, allowed: readonly T[]): T[] {
  const valid = new Set<string>(allowed)
  return toArray(raw)
    .map((value) => String(value))
    .filter((value): value is T => valid.has(value))
}

/**
 * Facette à buckets (`priceBuckets`) : des **index** dans la liste
 * fermée partagée, dédoublonnés ; tout index non entier ou hors bornes est ignoré.
 */
export function parseBucketIndexes(raw: unknown, buckets: readonly NumericBucket[]): number[] {
  const indexes = toArray(raw)
    .map((value) => Number.parseInt(String(value), 10))
    .filter((index) => Number.isInteger(index) && index >= 0 && index < buckets.length)
  return [...new Set(indexes)]
}

/** Une borne de tranche : vide = ouverte (`null`), nombre fini sinon ; `undefined` = invalide. */
function parseBound(raw: string): number | null | undefined {
  if (raw === '') return null
  const value = Number(raw)
  return Number.isFinite(value) ? value : undefined
}

/** Une entrée `"<slug>:<min>:<max>"` ; `null` si malformée ou entièrement ouverte. */
function parseAttributeRange(entry: unknown): AttributeRangeSelectionType | null {
  const parts = String(entry).split(':')
  if (parts.length !== 3 || !/^[a-z0-9-]+$/.test(parts[0])) return null

  const minValue = parseBound(parts[1])
  const maxValue = parseBound(parts[2])
  const invalid = minValue === undefined || maxValue === undefined
  if (invalid || (minValue === null && maxValue === null)) return null
  return { slug: parts[0], minValue, maxValue }
}

/**
 * Tranches d'attributs EAV : des chaînes `"<slug>:<min>:<max>"` (borne vide =
 * ouverte). Toute entrée malformée est ignorée.
 */
export function parseAttributeRanges(raw: unknown): AttributeRangeSelectionType[] {
  return toArray(raw).flatMap((entry) => {
    const range = parseAttributeRange(entry)
    return range ? [range] : []
  })
}

/**
 * Plafond libre valide : nombre fini, strictement positif et au plus
 * `CATALOGUE_CEILING_MAX`, sinon `null`. `integer` : arrondi à l'entier inférieur
 * (quantités, jours). Sert l'URL comme la réponse du modèle d'interprétation.
 */
export function toCeiling(raw: number, integer = false): number | null {
  const value = integer ? Math.floor(raw) : raw
  const valid = Number.isFinite(value) && value > 0 && value <= CATALOGUE_CEILING_MAX
  return valid ? value : null
}

/** Borne libre (`priceFrom`, `priceMax`, `moqMax`, `leadTimeMax`) lue dans la query string. */
export function parseCeiling(raw: unknown, integer = false): number | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  if (typeof raw === 'string' && raw.trim() === '') return null
  return toCeiling(Number(raw), integer)
}

/** Tri demandé ; valeur absente ou inconnue → tri par défaut (pertinence). */
export function parseProductSearchSort(raw: unknown): ProductSearchSort {
  const sort = PRODUCT_SEARCH_SORTS.find((candidate) => candidate === raw)
  return sort ?? DEFAULT_PRODUCT_SEARCH_SORT
}

/** Numéro de page : entier ≥ 1, sinon 1. */
export function parsePage(raw: unknown): number {
  const page = Number.parseInt(String(raw), 10)
  return Number.isInteger(page) && page > 0 ? page : 1
}

/** Valeurs qui activaient l'ancienne case « Fabriqué en Europe » (`madeInEurope`). */
const LEGACY_MADE_IN_EUROPE_VALUES: readonly unknown[] = ['true', '1']

/**
 * Zones de provenance demandées. Un ancien lien `madeInEurope=1` (case retirée,
 * ADR 0009) est lu comme la zone « Europe », qui inclut la France.
 */
export function parseOriginZones(qs: QueryString): OriginZone[] {
  const zones = parseEnumValues<OriginZone>(qs.originZones, ORIGIN_ZONES)
  const legacy = LEGACY_MADE_IN_EUROPE_VALUES.includes(qs.madeInEurope)
  return legacy ? [...new Set<OriginZone>([...zones, 'europe'])] : [...new Set(zones)]
}

/**
 * Filtres du catalogue lus dans la query string. Les anciens paramètres
 * `markingTechniqueIds` et `moqBuckets` (filtres retirés) sont ignorés.
 */
export function parseProductDirectoryFilters(qs: QueryString): ProductDirectoryFilters {
  return {
    search: parseSearchTerm(qs.search),
    categoryId: parsePositiveIds(qs.categoryId)[0] ?? null,
    attributeValueIds: parsePositiveIds(qs.attributeValueIds),
    attributeFlagIds: parsePositiveIds(qs.attributeFlagIds),
    certificationIds: parsePositiveIds(qs.certificationIds),
    supplierIds: parsePositiveIds(qs.supplierIds),
    originZones: parseOriginZones(qs),
    stockStatuses: parseEnumValues<ProductStockStatus>(qs.stockStatuses, PRODUCT_STOCK_STATUSES),
    priceBuckets: parseBucketIndexes(qs.priceBuckets, PRICE_BUCKETS),
    attributeRanges: parseAttributeRanges(qs.attributeRanges),
    newOnly: qs.newOnly === 'true',
    ecoOnly: qs.ecoOnly === 'true',
    priceFrom: parseCeiling(qs.priceFrom),
    priceMax: parseCeiling(qs.priceMax),
    moqMax: parseCeiling(qs.moqMax, true),
    leadTimeMax: parseCeiling(qs.leadTimeMax, true),
    imageSearchId: parseImageSearchId(qs[IMAGE_SEARCH_PARAM]),
    // Phrase d'origine d'une recherche élargie : même lecture qu'un terme, et rien sans terme.
    expandedFrom: qs.search ? parseSearchTerm(qs[SEARCH_EXPANDED_FROM_PARAM]) : null,
  }
}
