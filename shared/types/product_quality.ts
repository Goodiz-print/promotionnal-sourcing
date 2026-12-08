import { BASELINE_CONTENT_LOCALES, type ContentLocale } from './i18n.js'

/**
 * Manques signalés sur une fiche produit (alertes « qualité ») :
 * - `missing_image` : aucune image dans la galerie ;
 * - `missing_variant_image` : au moins une variante active sans image liée ;
 * - `missing_translation` : nom ou description vide dans une langue requise.
 */
export const PRODUCT_QUALITY_ISSUES = [
  'missing_image',
  'missing_variant_image',
  'missing_translation',
] as const

export type ProductQualityIssue = (typeof PRODUCT_QUALITY_ISSUES)[number]

/**
 * Familles de manques, telles que les filtres et les compteurs les exposent :
 * `missing_image` regroupe la galerie vide et les variantes sans image.
 */
export const PRODUCT_QUALITY_FILTERS = ['missing_image', 'missing_translation'] as const

export type ProductQualityFilter = (typeof PRODUCT_QUALITY_FILTERS)[number]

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
}

/**
 * Manques d'une fiche, et les langues requises qui lui manquent. Déclaré en
 * `type` : passé en props Inertia.
 */
export type ProductQualityReport = {
  issues: ProductQualityIssue[]
  missingLocales: ContentLocale[]
}

/**
 * Nombre de produits publiés concernés, par famille de manque. Un produit qui
 * cumule les deux manques compte dans chaque famille, une seule fois dans `total`.
 * Déclaré en `type` : passé en props Inertia (assignable à `JSONDataTypes`).
 */
export type ProductQualityCounts = {
  missingImage: number
  missingTranslation: number
  total: number
}

/** Organisation fournisseur ayant au moins un produit publié incomplet. */
export type OrganizationProductQualityCounts = ProductQualityCounts & {
  organizationId: number
}

/** Ligne SQL des compteurs (`COUNT` renvoyé en chaîne par PostgreSQL). */
export interface ProductQualityCountsRow {
  missing_image: string | number
  missing_translation: string | number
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
