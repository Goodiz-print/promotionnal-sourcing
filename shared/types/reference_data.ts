/**
 * Cache des données de référence du catalogue (#338) : catégories, attributs,
 * valeurs d'attribut, techniques de marquage et certifications, avec leurs
 * traductions. Voir `ReferenceDataService` et « Cache des données de
 * référence » dans `docs/catalogue.md`.
 */

/** Jeux de données de référence mis en cache, invalidés séparément. */
export const REFERENCE_DATA_KINDS = [
  'categories',
  'availableCategories',
  'attributes',
  'attributeValues',
  'certifications',
  'markingTechniques',
] as const

export type ReferenceDataKind = (typeof REFERENCE_DATA_KINDS)[number]

/**
 * Durée de vie d'une entrée (5 min), filet de sécurité. Le cache est **propre à
 * chaque process** (web, worker) ; une invalidation est propagée aux autres par
 * les compteurs de version en base (`ReferenceDataVersionStore`), lus au plus
 * toutes les `REFERENCE_DATA_VERSION_CHECK_MS`. Si cette lecture échoue, seule
 * l'expiration borne l'obsolescence.
 */
export const REFERENCE_DATA_CACHE_TTL_MS = 5 * 60_000

/** Intervalle minimal entre deux lectures des compteurs de version. */
export const REFERENCE_DATA_VERSION_CHECK_MS = 2_000

/** Compteurs de version des jeux, partagés entre les process. */
export interface ReferenceDataVersionStore {
  /** Version courante de chaque jeu (`0` si jamais invalidé : jeu absent de la table). */
  read(): Promise<ReadonlyMap<ReferenceDataKind, number>>
  /** Incrémente la version des jeux donnés. */
  bump(kinds: readonly ReferenceDataKind[]): Promise<void>
}

/**
 * Âge minimal d'une entrée avant qu'un identifiant absent ne force son
 * rechargement : au-delà d'un rechargement toutes les 5 s par jeu, une fiche
 * qui référence un identifiant introuvable ne peut pas saturer la base.
 */
export const REFERENCE_DATA_MIN_RELOAD_MS = 5_000

/** Entrée du cache : le chargement (partagé par les lectures concurrentes) et son expiration. */
export interface ReferenceDataCacheEntry {
  value: Promise<unknown>
  /** Horodatage (ms) du chargement. */
  loadedAt: number
  /** Horodatage (ms) au-delà duquel l'entrée est rechargée. */
  expiresAt: number
}

/** Réglages du cache ; `now` est remplaçable en test. */
export interface ReferenceDataCacheOptions {
  /** Durée de vie (ms) ; `0` désactive le cache (chaque lecture recharge). */
  ttlMs: number
  now?: () => number
  /** Compteurs partagés entre process ; sans eux, l'invalidation reste locale. */
  store?: ReferenceDataVersionStore
  /** Intervalle minimal entre deux lectures des compteurs (défaut `REFERENCE_DATA_VERSION_CHECK_MS`). */
  versionCheckMs?: number
}

/** Entité de référence dont on veut le libellé (pastilles des filtres actifs). */
export interface ReferenceLabelSource<Row extends { locale: string }> {
  id: number
  sourceLocale: string
  translations: readonly Row[]
}

/** Options de `labelsById` (`#shared/helpers/reference_data`). */
export interface LabelsByIdOptions<Row> {
  locale: string
  /** Lit le libellé d'une ligne de traduction (`name`, `label`…). */
  label: (row: Row) => string | null | undefined
}

/** Lien d'un produit (ou d'une variante) vers un attribut et, s'il y a lieu, une valeur. */
export interface AttributeLink {
  attributeId: number
  attributeValueId: number | null
}

/**
 * Liens d'une fiche produit vers les données de référence, tels que préchargés
 * par `ProductCatalogueService.findBySlug` (identifiants seuls).
 */
export interface ProductReferenceLinks {
  categoryId: number | null
  productAttributes: readonly AttributeLink[]
  variants: readonly { attributes: readonly AttributeLink[] }[]
  certifications: readonly { id: number }[]
  markingPositions: readonly { techniques: readonly { markingTechniqueId: number }[] }[]
  markingPriceTiers: readonly { markingTechniqueId: number }[]
}

/** Identifiants de référence d'une fiche produit, par jeu de données (sans doublon). */
export interface ProductReferenceIds {
  categoryIds: number[]
  attributeIds: number[]
  attributeValueIds: number[]
  certificationIds: number[]
  markingTechniqueIds: number[]
}
