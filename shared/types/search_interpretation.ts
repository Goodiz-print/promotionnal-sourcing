import type { AiCallStatus, TranslationUsage } from './ai.js'
import type { OriginZone, ProductDirectoryFilters } from './product.js'

/**
 * Interprétation d'une requête en langage naturel (lot 2 de la recherche) :
 * « mug céramique moins de 2 € fabriqué en Europe » → terme résiduel « mug
 * céramique » + filtres (catégorie, prix maximum, provenance). Faite par un
 * modèle de langage, **à la validation seulement** (jamais pendant la frappe).
 */

/** Nombre minimal de mots d'une requête pour tenter une interprétation. */
export const SEARCH_INTERPRETATION_MIN_WORDS = 3

/** Délai maximal de l'interprétation ; au-delà, la recherche simple prend le relais. */
export const SEARCH_INTERPRETATION_TIMEOUT_MS = 3000

/** Durée de vie d'une interprétation en cache (le référentiel peut changer). */
export const SEARCH_INTERPRETATION_CACHE_TTL_MS = 60 * 60 * 1000

/** Nombre d'interprétations gardées en cache (les plus anciennes sont évincées). */
export const SEARCH_INTERPRETATION_CACHE_SIZE = 500

/**
 * Appels au modèle autorisés par visiteur (compte, ou adresse IP à défaut) : une
 * validation humaine en demande quelques-uns par minute, un script des centaines.
 * Au-delà, la recherche simple est servie. Une phrase déjà en cache ne compte pas.
 */
export const SEARCH_INTERPRETATION_RATE = { requests: 10, duration: '1 min' } as const

/** Paramètre d'URL qui demande l'interprétation (posé par la barre à la validation). */
export const SEARCH_INTERPRET_PARAM = 'interpret'

/**
 * Demande vague (« un cadeau pour un salon écolo ») : la phrase ne nomme aucun
 * produit, le modèle propose alors quelques noms de produits concrets, qui
 * remplacent la phrase comme terme cherché. Ce paramètre d'URL garde la phrase
 * d'origine, pour dire à l'écran que la recherche a été élargie et y revenir.
 */
export const SEARCH_EXPANDED_FROM_PARAM = 'expandedFrom'

/** Nombre maximal de produits proposés pour une demande vague. */
export const SEARCH_SUGGESTED_TERMS_MAX = 5

/** Longueur maximale d'un nom de produit proposé. */
export const SEARCH_SUGGESTED_TERM_MAX_LENGTH = 40

/** Séparateur des produits proposés dans le terme cherché (« tote bag, gourde »). */
export const SEARCH_SUGGESTED_TERMS_SEPARATOR = ', '

/** Une entrée du référentiel montré au modèle : identifiant et libellé localisé. */
export interface SearchVocabularyEntry {
  id: number
  label: string
}

/**
 * Référentiel fermé dans lequel le modèle choisit : il ne peut rendre que des
 * identifiants présents ici (tout autre est écarté par `sanitizeInterpretation`).
 */
export interface SearchVocabulary {
  categories: SearchVocabularyEntry[]
  materials: SearchVocabularyEntry[]
  colors: SearchVocabularyEntry[]
  certifications: SearchVocabularyEntry[]
  markingTechniques: SearchVocabularyEntry[]
  originZones: readonly OriginZone[]
}

/** Listes d'identifiants du référentiel, telles que le modèle les rend. */
export const SEARCH_VOCABULARY_ID_LISTS = [
  'materialIds',
  'colorIds',
  'certificationIds',
  'markingTechniqueIds',
] as const

/** Filtres que l'interprétation peut poser — sous-ensemble des filtres du catalogue. */
export type InterpretedFilters = Pick<
  ProductDirectoryFilters,
  | 'priceMax'
  | 'moqMax'
  | 'leadTimeMax'
  | 'originZones'
  | 'categoryId'
  | 'attributeValueIds'
  | 'certificationIds'
  | 'markingTechniqueIds'
  | 'ecoOnly'
>

/** Requête interprétée : ce qu'il reste à chercher en texte, et les filtres extraits. */
export interface SearchInterpretation {
  /** Terme résiduel (peut être vide : tout est passé en filtres). */
  term: string
  filters: InterpretedFilters
  /**
   * Produits concrets proposés pour une demande vague, dans la langue de la
   * phrase. Toujours vide quand la phrase nomme un produit (`term` non vide).
   */
  suggestedTerms: string[]
}

/**
 * Recherche élargie affichée par le catalogue : la phrase d'origine et les produits
 * cherchés. Alias de type et non interface : une prop de page Inertia doit être
 * sérialisable en JSON, ce qu'une interface (sans signature d'index) ne prouve pas.
 */
export type SearchExpansionType = {
  from: string
  terms: string[]
}

/** Ce qu'on demande au modèle. */
export interface SearchInterpretationRequest {
  query: string
  locale: string
  vocabulary: SearchVocabulary
  /** Interrompt l'appel au fournisseur quand le délai est dépassé. */
  signal?: AbortSignal
}

/**
 * Pastille d'un filtre actif dans la barre de recherche. `param` / `value`
 * désignent le paramètre d'URL à retirer pour l'enlever (`value` `null` : le
 * paramètre entier ; sinon cette seule valeur d'un paramètre répété).
 */
export const SEARCH_CHIP_KINDS = [
  'category',
  'priceMax',
  'moqMax',
  'leadTimeMax',
  'originZone',
  'attributeValue',
  'certification',
  'markingTechnique',
  'supplier',
  'eco',
] as const

export type SearchChipKind = (typeof SEARCH_CHIP_KINDS)[number]

export type SearchFilterChipType = {
  kind: SearchChipKind
  param: string
  value: string | null
  /** Libellé localisé issu du référentiel (catégorie, valeur, label, technique). */
  label: string | null
  /** Valeur numérique d'un plafond (prix, MOQ, délai) ; `null` pour les autres pastilles. */
  amount: number | null
}

/** Libellés localisés des entités référencées par des filtres, par identifiant. */
export interface SearchFilterLabels {
  categories: Record<number, string>
  attributeValues: Record<number, string>
  certifications: Record<number, string>
  markingTechniques: Record<number, string>
  /** Fiches fournisseur publiées seulement : une fiche masquée n'a pas de libellé. */
  suppliers: Record<number, string>
}

/** Une interprétation en cache et son échéance (horodatage en millisecondes). */
export interface SearchInterpretationCacheEntry {
  value: SearchInterpretation
  expiresAt: number
}

/** Restriction d'une lecture de libellés : par identifiants, ou par attribut (ses valeurs). */
export interface SearchLabelScope {
  ids?: number[]
  attributeSlug?: string
}

/** Fiches fournisseur à nommer : celles-ci (`ids`), sinon les `limit` premières par nom. */
export interface SupplierLabelScope {
  ids?: number[]
  limit?: number
}

/** Filtres qui référencent des entités du référentiel (leurs libellés font les pastilles). */
export type LabelledFilters = Pick<
  ProductDirectoryFilters,
  'categoryId' | 'attributeValueIds' | 'certificationIds' | 'markingTechniqueIds' | 'supplierIds'
>

/** Suivi d'un appel au modèle d'interprétation : tokens à remplir, signal d'interruption. */
export interface SearchInterpreterCall {
  usage: TranslationUsage
  signal: AbortSignal
}

/** Issue d'un appel au modèle d'interprétation, telle qu'elle est tracée dans `ai_calls`. */
export interface SearchInterpreterCallOutcome {
  locale: string
  usage: TranslationUsage
  durationMs: number
  status: AiCallStatus
  error: string | null
}
