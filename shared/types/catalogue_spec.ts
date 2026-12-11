import type { AttributeDataType, AttributeFilterMode, CatalogueManager } from './attribute.js'

/** Portée du référentiel chargé depuis les classeurs (`CATALOGUE_REFERENTIAL_SCOPE`). */
export const REFERENTIAL_SCOPES = ['reviewed', 'all'] as const
export type ReferentialScope = (typeof REFERENTIAL_SCOPES)[number]

/** Mode d'écriture du référentiel (`CATALOGUE_REFERENTIAL_MODE`). */
export const REFERENTIAL_MODES = ['authoritative', 'bootstrap'] as const
export type ReferentialMode = (typeof REFERENTIAL_MODES)[number]

export interface ReferentialOptions {
  scope: ReferentialScope
  mode: ReferentialMode
}

/** Statuts de relecture d'une ligne de classeur qui changent sa prise en compte. */
export const SPEC_STATUS_REVIEWED = 'Validé'
export const SPEC_STATUS_REMOVED = 'Supprimer'

/** Types de champ des classeurs. */
export const SPEC_FIELD_TYPES = ['liste', 'liste multiple', 'oui/non', 'nombre', 'texte'] as const
export type SpecFieldType = (typeof SPEC_FIELD_TYPES)[number]

/** Instantané JSON d'un onglet (`database/data/catalogue/spec/*.json`). */
export interface SpecSnapshot {
  source: { workbook: string; sha256: string; sheet: string }
  rows: SpecSnapshotRow[]
}

/** Une ligne d'onglet, fidèle : en-tête de colonne → cellule. */
export type SpecSnapshotRow = Record<string, string | number | null>

/** Ligne de l'onglet « Champs par catégorie ». */
export interface SpecFieldRow {
  row: number
  categoryName: string
  subcategoryName: string
  label: string
  type: SpecFieldType
  unit: string | null
  values: string[]
  isRequired: boolean
  isFilter: boolean
  status: string | null
}

/** Ligne de l'onglet « Filtres par catégorie ». */
export interface SpecFilterRow {
  row: number
  categoryName: string
  subcategoryName: string
  order: number
  label: string
  type: SpecFieldType
  unit: string | null
  isDefaultVisible: boolean
  ranges: ReferentialRange[]
  status: string | null
}

/** Tranche d'un filtre numérique ; `null` = borne ouverte. */
export interface ReferentialRange {
  minValue: number | null
  maxValue: number | null
}

export interface ReferentialValue {
  slug: string
  /** Libellés par langue (français toujours présent). */
  labels: Record<string, string>
  position: number
  synonyms: string[]
  hex: string | null
  /** Valeur parente : `<slug d'attribut>/<slug de valeur>` (nuance → famille). */
  parentKey: string | null
  managedBy: CatalogueManager
}

export interface ReferentialAttribute {
  slug: string
  type: AttributeDataType
  /** Noms par langue (français toujours présent). */
  names: Record<string, string>
  unit: string | null
  isFilterable: boolean
  isMultiple: boolean
  filterMode: AttributeFilterMode
  isVariantAxis: boolean
  managedBy: CatalogueManager
  values: ReferentialValue[]
}

export interface ReferentialLink {
  categorySlug: string
  attributeSlug: string
  isRequiredForPublication: boolean
  isFilter: boolean
  isDefaultVisible: boolean
  position: number
  ranges: ReferentialRange[]
  managedBy: CatalogueManager
}

/** Référentiel des attributs : celui voulu (classeurs) ou celui lu en base. */
export interface Referential {
  attributes: ReferentialAttribute[]
  links: ReferentialLink[]
}

/** Catégorie connue, pour retrouver une sous-catégorie du classeur par ses noms. */
export interface SpecCategory {
  slug: string
  parentSlug: string | null
  name: string
}

/** Identité imposée d'un attribut partagé entre plusieurs lignes du classeur. */
export interface SpecFixedAttribute {
  slug: string
  name: string
  isMultiple: boolean
  /** Valeurs imposées, dans l'ordre : slug, libellé, synonymes. */
  values: { slug: string; label: string; synonyms?: string[] }[]
  /** Libellé du classeur → slug de valeur, quand il diffère du libellé imposé. */
  valueAliases: Record<string, string>
}

/** Décisions prises à la main sur l'identité des attributs (`decisions.ts`). */
export interface SpecDecisions {
  /** Libellés de champ qui désignent la liste fermée des matières. */
  materialLabels: readonly string[]
  /** Libellé de matière du classeur → slug de matière ; `null` = en attente de validation. */
  materialSynonyms: Readonly<Record<string, string | null>>
  /** Libellé de champ → libellé canonique (même concept sous deux noms). */
  labelAliases: Readonly<Record<string, string>>
  /** Listes partagées par toutes les sous-catégories qui portent ce libellé. */
  sharedListLabels: readonly string[]
  /** `libellé` ou `libellé|unité` → slug imposé (attribut partagé). */
  sharedSlugs: Readonly<Record<string, string>>
  /** `<slug de sous-catégorie>|<libellé>` → slug imposé (attribut propre ou regroupé). */
  categorySlugs: Readonly<Record<string, string>>
  /** Attributs à valeurs imposées, par slug. */
  fixedAttributes: Readonly<Record<string, SpecFixedAttribute>>
  /** Slugs proposés sur chaque déclinaison. */
  variantAxisSlugs: readonly string[]
}

/** Entrées de la construction du référentiel voulu. */
export interface WantedReferentialInput {
  base: Referential
  fields: SpecFieldRow[]
  filters: SpecFilterRow[]
  categories: SpecCategory[]
  decisions: SpecDecisions
  scope: ReferentialScope
}

/** Ce qui existe en base et sert à protéger les suppressions. */
export interface ReferentialUsage {
  /** Slugs des attributs portés par au moins un produit. */
  attributeSlugs: ReadonlySet<string>
  /** Clés `<attribut>/<valeur>` des valeurs portées par un produit ou parentes d'une autre. */
  valueKeys: ReadonlySet<string>
}

export interface ReferentialDiffInput {
  wanted: Referential
  current: Referential
  usage: ReferentialUsage
  mode: ReferentialMode
}

/** Écart entre le référentiel voulu et la base : seul ce qui est listé est écrit. */
export interface ReferentialDiff {
  attributesToSave: ReferentialAttribute[]
  valuesToSave: { attributeSlug: string; value: ReferentialValue }[]
  linksToSave: ReferentialLink[]
  attributesToRemove: string[]
  valuesToRemove: { attributeSlug: string; valueSlug: string }[]
  linksToRemove: { categorySlug: string; attributeSlug: string }[]
  /** Lignes disparues du référentiel mais conservées car encore portées par un produit. */
  kept: string[]
}
