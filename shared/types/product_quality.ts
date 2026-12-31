import { BASELINE_CONTENT_LOCALES, type ContentLocale } from './i18n.js'

/**
 * Manques signalés sur une fiche produit (alertes « qualité ») :
 * - `missing_image` : aucune image dans la galerie ;
 * - `missing_variant_image` : au moins une variante active sans image liée ;
 * - `missing_translation` : nom ou description vide dans une langue requise ;
 * - `missing_required_attribute` : caractéristique obligatoire de la catégorie
 *   (ou d'un ancêtre, `category_attributes.is_required_for_publication`) non renseignée ;
 * - `missing_origin` : ni pays ni zone d'origine.
 *
 * Aucun de ces manques ne bloque la publication : ils alimentent des alertes,
 * des compteurs et des filtres (décision du client).
 */
export const PRODUCT_QUALITY_ISSUES = [
  'missing_image',
  'missing_variant_image',
  'missing_translation',
  'missing_required_attribute',
  'missing_origin',
] as const

export type ProductQualityIssue = (typeof PRODUCT_QUALITY_ISSUES)[number]

/**
 * Familles de manques, telles que les filtres et les compteurs les exposent :
 * `missing_image` regroupe la galerie vide et les variantes sans image.
 */
export const PRODUCT_QUALITY_FILTERS = [
  'missing_image',
  'missing_translation',
  'missing_required_attribute',
  'missing_origin',
] as const

export type ProductQualityFilter = (typeof PRODUCT_QUALITY_FILTERS)[number]

/**
 * Familles de la notification périodique (cf. `ProductQualityAlertService`) :
 * images et traductions seulement. Les caractéristiques et l'origine restent
 * des compteurs et des filtres, sans notification.
 */
export const PRODUCT_QUALITY_ALERT_FILTERS = [
  'missing_image',
  'missing_translation',
] as const satisfies readonly ProductQualityFilter[]

/** Langues dont le nom et la description sont exigés : français et anglais. */
export const REQUIRED_CONTENT_LOCALES: readonly ContentLocale[] = BASELINE_CONTENT_LOCALES

/** Ce que la règle lit d'une traduction. */
export interface ProductQualityTranslationInput {
  locale: string
  name: string | null
  description: string | null
}

/** Ce que la règle lit d'une variante. */
export interface ProductQualityVariantInput {
  isActive: boolean
  imageId: number | null
}

/** Données d'une fiche nécessaires au calcul de ses manques. */
export interface ProductQualityInput {
  imageCount: number
  variants: readonly ProductQualityVariantInput[]
  translations: readonly ProductQualityTranslationInput[]
  /** Pays d'origine (ISO 3166-1 alpha-2), `null` si non renseigné. */
  originCountry: string | null
  /** Zone d'origine (dérivée ou repli), `null` si inconnue. */
  originZone: string | null
  /**
   * Caractéristiques obligatoires non renseignées, calculées par l'appelant
   * (noms traduits sur le formulaire, slugs dans la liste) : la règle ne lit
   * que leur présence et les rend telles quelles.
   */
  missingAttributes: readonly string[]
}

/**
 * Manques d'une fiche, et les langues requises qui lui manquent. Déclaré en
 * `type` : passé en props Inertia.
 */
export type ProductQualityReport = {
  issues: ProductQualityIssue[]
  missingLocales: ContentLocale[]
  missingAttributes: string[]
}

/** Ce que la règle « caractéristique obligatoire » lit d'une facette résolue. */
export interface RequiredFacetInput {
  attributeId: number
  slug: string
  name: string | null
  isRequiredForPublication: boolean
}

/** Caractéristique obligatoire non renseignée sur une fiche (nom traduit, `null` sans traduction). */
export type MissingRequiredAttribute = {
  attributeId: number
  slug: string
  name: string | null
}

/**
 * Nombre de produits publiés concernés, par famille de manque. Un produit qui
 * cumule plusieurs manques compte dans chaque famille, une seule fois dans
 * `total` (calculé sur les familles demandées, toutes par défaut).
 * Déclaré en `type` : passé en props Inertia (assignable à `JSONDataTypes`).
 */
export type ProductQualityCounts = {
  missingImage: number
  missingTranslation: number
  missingRequiredAttribute: number
  missingOrigin: number
  total: number
}

/** Compteur de chaque famille de manque dans `ProductQualityCounts`. */
export const PRODUCT_QUALITY_COUNT_KEYS = {
  missing_image: 'missingImage',
  missing_translation: 'missingTranslation',
  missing_required_attribute: 'missingRequiredAttribute',
  missing_origin: 'missingOrigin',
} as const satisfies Record<ProductQualityFilter, Exclude<keyof ProductQualityCounts, 'total'>>

export type ProductQualityCountKey = (typeof PRODUCT_QUALITY_COUNT_KEYS)[ProductQualityFilter]

/** Ligne d'un encart de compteurs : une famille concernée, son compteur et son nombre. */
export type ProductQualityAlertLine = {
  filter: ProductQualityFilter
  key: ProductQualityCountKey
  count: number
}

/**
 * Compteurs qualité de l'accueil du back-office (mêmes champs que
 * `AdminDashboardStats`) : `null` quand ils ne sont pas calculés.
 */
export type AdminProductQualityStats = {
  productsMissingImage: number | null
  productsMissingTranslation: number | null
  productsMissingRequiredAttribute: number | null
  productsMissingOrigin: number | null
  productsWithQualityIssues: number | null
}

/** Organisation fournisseur ayant au moins un produit publié incomplet. */
export type OrganizationProductQualityCounts = ProductQualityCounts & {
  organizationId: number
}

/** Ligne SQL des compteurs (`COUNT` renvoyé en chaîne par PostgreSQL). */
export interface ProductQualityCountsRow {
  missing_image: string | number
  missing_translation: string | number
  missing_required_attribute: string | number
  missing_origin: string | number
  total: string | number
}

/** Ligne SQL des compteurs groupés par organisation. */
export interface OrganizationProductQualityCountsRow extends ProductQualityCountsRow {
  organization_id: string | number
}

/** Rôles d'organisation prévenus des produits incomplets : ceux qui gèrent le catalogue. */
export const PRODUCT_QUALITY_ALERT_ROLES = ['owner', 'admin'] as const

/** Bilan d'une passe d'alertes qualité (nombre de notifications créées). */
export interface ProductQualityAlertResult {
  /** Organisations fournisseurs prévenues. */
  organizations: number
  /** Membres (owner, admin) notifiés. */
  members: number
  /** Administrateurs plateforme notifiés. */
  admins: number
}

/**
 * Données d'une alerte qualité (`NotificationData`) : compteurs, et pour
 * l'alerte fournisseur l'organisation concernée (un membre peut en gérer plusieurs).
 */
export type ProductQualityNotificationData = {
  missingImage: number
  missingTranslation: number
  total: number
  organizationId?: number
  organizationName?: string
}

/** Organisation à prévenir : ses compteurs et son nom (texte de la notification). */
export type AlertableOrganization = OrganizationProductQualityCounts & {
  organizationName: string
}
