import type { TranslatableEntity } from '../types/ai.js'
import type {
  LabelsByIdOptions,
  ProductReferenceIds,
  ProductReferenceLinks,
  ReferenceDataCacheEntry,
  ReferenceDataKind,
  ReferenceLabelSource,
} from '../types/reference_data.js'

/**
 * Jeux du cache à oublier quand une traduction de l'entité change (correction
 * admin, #338). Le libellé d'une catégorie figure aussi dans la liste calculée
 * des catégories disponibles ; un produit n'est pas une donnée de référence.
 */
const REFERENCE_KINDS_BY_ENTITY: Record<TranslatableEntity, readonly ReferenceDataKind[]> = {
  product: [],
  category: ['categories', 'availableCategories'],
  attribute: ['attributes'],
  attribute_value: ['attributeValues'],
  certification: ['certifications'],
  marking_technique: ['markingTechniques'],
}

/** Jeux du cache des données de référence qui portent les traductions de `entity`. */
export function referenceKindsOf(entity: TranslatableEntity): readonly ReferenceDataKind[] {
  return REFERENCE_KINDS_BY_ENTITY[entity]
}

/** Une entrée du cache est servie tant qu'elle n'a pas expiré. */
export function isReferenceEntryFresh(
  entry: ReferenceDataCacheEntry | undefined,
  now: number
): entry is ReferenceDataCacheEntry {
  return entry !== undefined && entry.expiresAt > now
}

/** Une entrée chargée depuis au moins `minAgeMs` peut être rechargée de force. */
export function isReferenceEntryReloadable(
  entry: ReferenceDataCacheEntry | undefined,
  now: number,
  minAgeMs: number
): boolean {
  return entry === undefined || now - entry.loadedAt >= minAgeMs
}

/**
 * Fige les données d'un modèle partagé entre requêtes : `$extras` (et ceux de
 * ses traductions) devient immuable, toute écriture lève en mode strict au lieu
 * de fuiter vers la requête suivante.
 */
export function freezeSharedModel<T extends { $extras: object; translations?: readonly unknown[] }>(
  model: T
): T {
  Object.freeze(model.$extras)
  ;(model.translations ?? []).forEach((row) => {
    const extras = (row as { $extras?: object }).$extras
    if (extras) Object.freeze(extras)
  })
  return model
}

/** Index d'une liste par identifiant (recherche en O(1) depuis le cache). */
export function indexById<T extends { id: number }>(rows: readonly T[]): Map<number, T> {
  return new Map(rows.map((row) => [row.id, row]))
}

/**
 * Libellé d'une entité de référence dans `locale`, sinon dans sa langue source ;
 * `null` si aucune des deux n'est traduite. Même règle que le libellé SQL des
 * pastilles (`coalesce(locale, langue source)`), sans autre repli.
 */
export function sourceLocaleLabel<Row extends { locale: string }>(
  source: ReferenceLabelSource<Row>,
  { locale, label }: LabelsByIdOptions<Row>
): string | null {
  const read = (wanted: string) => {
    const row = source.translations.find((translation) => translation.locale === wanted)
    return row ? (label(row) ?? null) : null
  }
  return read(locale) ?? read(source.sourceLocale)
}

/**
 * Libellés des entités `ids` lues dans `sources`, par identifiant. Une entité
 * inconnue ou sans libellé dans `locale` ni dans sa langue source est écartée.
 */
export function labelsById<Row extends { locale: string }>(
  sources: ReadonlyMap<number, ReferenceLabelSource<Row>>,
  ids: readonly number[],
  options: LabelsByIdOptions<Row>
): Record<number, string> {
  const entries = ids.flatMap((id) => {
    const source = sources.get(id)
    const label = source ? sourceLocaleLabel(source, options) : null
    return label === null ? [] : [[id, label] as const]
  })
  return Object.fromEntries(entries)
}

/** Identifiants distincts, dans l'ordre de première apparition. */
function distinct(ids: readonly (number | null)[]): number[] {
  return [...new Set(ids.filter((id): id is number => id !== null))]
}

/**
 * Identifiants des données de référence qu'une fiche produit doit résoudre :
 * catégorie, attributs et valeurs (du produit et de ses variantes),
 * certifications et techniques de marquage (positions et grille de prix).
 */
export function productReferenceIds(product: ProductReferenceLinks): ProductReferenceIds {
  const links = [
    ...product.productAttributes,
    ...product.variants.flatMap((variant) => variant.attributes),
  ]
  const techniques = [
    ...product.markingPositions.flatMap((position) => position.techniques),
    ...product.markingPriceTiers,
  ]
  return {
    categoryIds: distinct([product.categoryId]),
    attributeIds: distinct(links.map((link) => link.attributeId)),
    attributeValueIds: distinct(links.map((link) => link.attributeValueId)),
    certificationIds: distinct(product.certifications.map((certification) => certification.id)),
    markingTechniqueIds: distinct(techniques.map((technique) => technique.markingTechniqueId)),
  }
}
