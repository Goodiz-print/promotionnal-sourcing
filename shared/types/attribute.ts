import type { ContentLocale, Locale } from './i18n.js'

/**
 * Nature de la donnee portee par un attribut (facette).
 * `enum` : valeurs enumerees (couleur, matiere) ; `number` : mesure libre
 * (grammage) ; `string`/`boolean` : cas simples.
 */
export const ATTRIBUTE_DATA_TYPES = ['string', 'number', 'boolean', 'enum'] as const
export type AttributeDataType = (typeof ATTRIBUTE_DATA_TYPES)[number]

/**
 * Combinaison de deux valeurs cochées dans un même filtre (ADR 0009) : `any` =
 * OU (le produit porte l'une des valeurs), `all` = ET (il les porte toutes).
 * Distinct de `isMultiple` : couleur et matière sont multiples mais en OU.
 */
export const ATTRIBUTE_FILTER_MODES = ['any', 'all'] as const
export type AttributeFilterMode = (typeof ATTRIBUTE_FILTER_MODES)[number]

/** Sens de déplacement d'une valeur dans l'ordre d'affichage de son attribut. */
export const ATTRIBUTE_VALUE_MOVE_DIRECTIONS = ['up', 'down'] as const
export type AttributeValueMoveDirection = (typeof ATTRIBUTE_VALUE_MOVE_DIRECTIONS)[number]

/**
 * Qui tient une ligne du référentiel (attribut, valeur, lien de catégorie) :
 * `spec` = le référentiel versionné, réécrit à chaque déploiement ; `admin` =
 * créée ou reprise depuis le back-office.
 */
export const CATALOGUE_MANAGERS = ['admin', 'spec'] as const
export type CatalogueManager = (typeof CATALOGUE_MANAGERS)[number]

/**
 * Origine d'une valeur d'attribut portée par un produit : `manual` = saisie
 * (fournisseur, admin), `feed` = écrite par un import de flux.
 */
export const PRODUCT_ATTRIBUTE_SOURCES = ['manual', 'feed'] as const
export type ProductAttributeSource = (typeof PRODUCT_ATTRIBUTE_SOURCES)[number]

export interface AttributeTranslationType {
  locale: Locale
  name: string
}

export interface AttributeValueTranslationType {
  locale: Locale
  label: string
}

/**
 * Déclarés en `type` (et non `interface`) pour rester assignables aux props
 * Inertia (`Record<string, JSONDataTypes>`) : une interface n'a pas de
 * signature d'index implicite.
 */
export type AttributeType = {
  id: number
  name: string | null
  slug: string
  type: AttributeDataType
  unit: string | null
  isFilterable: boolean
  /** Liste multiple : un produit peut porter plusieurs valeurs. */
  isMultiple: boolean
  filterMode: AttributeFilterMode
  /** Proposé sur chaque déclinaison (couleur, nuance, taille). */
  isVariantAxis: boolean
  createdAt: string
  updatedAt: string | null
}

export type AttributeValueType = {
  id: number
  attributeId: number
  value: string
  label: string | null
  slug: string
  synonyms: string[]
  /** Code couleur `#RRGGBB` pour la pastille à l'écran (couleurs uniquement). */
  hex: string | null
  /**
   * Couleur à 2 niveaux : identifiant de la valeur famille (N1) d'une nuance
   * (N2). `null` pour une valeur sans parent (familles, matières…).
   */
  parentValueId: number | null
  /** Rang d'affichage dans l'attribut (ordre du référentiel). */
  position: number
  createdAt: string
  updatedAt: string | null
}

export type AttributeWithValuesType = AttributeType & {
  values: AttributeValueType[]
}

/**
 * Création d'une facette (administration, #48). Le `type` et le `slug` sont
 * figés ensuite : les produits, les filtres et les URLs s'appuient dessus.
 * Seule la traduction de `sourceLocale` est requise, les autres langues sont
 * générées (#75).
 */
export interface CreateAttributeData {
  slug: string
  type: AttributeDataType
  unit?: string | null
  isFilterable?: boolean
  /** Réservé aux listes (`type = enum`), comme `filterMode = all`. */
  isMultiple?: boolean
  filterMode?: AttributeFilterMode
  isVariantAxis?: boolean
  sourceLocale: ContentLocale
  translations: Partial<Record<ContentLocale, { name: string }>>
}

export interface UpdateAttributeData {
  unit?: string | null
  isFilterable?: boolean
  isMultiple?: boolean
  filterMode?: AttributeFilterMode
  isVariantAxis?: boolean
  sourceLocale?: ContentLocale
  translations?: Partial<Record<ContentLocale, { name?: string }>>
}

/**
 * Contexte du validateur de mise à jour : le type de l'attribut est figé, il
 * n'est pas dans la saisie, mais « liste multiple » et le mode ET en dépendent.
 */
export interface AttributeValidationMeta {
  attributeType: AttributeDataType
}

/**
 * Création d'une valeur de facette. La valeur canonique (`value`, utilisée par
 * le filtrage) reprend le `slug`, figé ensuite.
 */
export interface CreateAttributeValueData {
  slug: string
  sourceLocale: ContentLocale
  synonyms?: string[]
  translations: Partial<Record<ContentLocale, { label: string }>>
}

export interface UpdateAttributeValueData {
  sourceLocale?: ContentLocale
  synonyms?: string[]
  translations?: Partial<Record<ContentLocale, { label?: string }>>
}

/**
 * Ligne de la liste d'administration des facettes. Déclaré en `type` (props
 * Inertia).
 */
export type AttributeAdminType = {
  id: number
  slug: string
  name: string | null
  type: AttributeDataType
  unit: string | null
  isFilterable: boolean
  isMultiple: boolean
  filterMode: AttributeFilterMode
  isVariantAxis: boolean
  managedBy: CatalogueManager
  valuesCount: number
  /** Nombre de produits qui renseignent cette facette. */
  productsCount: number
}

/**
 * Valeur éditée en ligne : seul le libellé de sa langue source est modifiable
 * dans l'écran, les autres langues sont générées.
 */
export type AttributeValueEditType = {
  id: number
  slug: string
  sourceLocale: ContentLocale
  /** Libellé dans `sourceLocale` (chaîne vide si absent). */
  label: string
  synonyms: string[]
  position: number
  managedBy: CatalogueManager
  /** Valeur utilisée par des produits : suppression refusée. */
  productsCount: number
}

export type AttributeEditType = {
  id: number
  slug: string
  type: AttributeDataType
  unit: string | null
  isFilterable: boolean
  isMultiple: boolean
  filterMode: AttributeFilterMode
  isVariantAxis: boolean
  managedBy: CatalogueManager
  sourceLocale: ContentLocale
  translations: Record<ContentLocale, { name: string; isAuto: boolean }>
  values: AttributeValueEditType[]
}
