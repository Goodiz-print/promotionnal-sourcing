import type { ProductQualityCounts } from './product_quality.js'
import type { RfqStatus } from './rfq.js'

/**
 * Types du tableau de bord applicatif (`dashboard.show`). Déclarés en `type`
 * (et non `interface`) pour rester assignables à `Record<string, JSONDataTypes>`
 * — contrainte de typage des props Inertia.
 */

/** Nombre de demandes de devis de l'acheteur, par statut. */
export type BuyerRfqCountsType = Record<RfqStatus, number>

/** Réponse récente d'un fournisseur à une demande de l'acheteur. */
export type BuyerRecentResponseType = {
  rfqId: number
  rfqTitle: string
  supplierName: string
  respondedAt: string
}

export type BuyerDashboardType = {
  rfqCounts: BuyerRfqCountsType
  recentResponses: BuyerRecentResponseType[]
}

export type SupplierDashboardType = {
  /** Demandes reçues que le fournisseur n'a pas encore ouvertes (statut `sent`). */
  unreadRfqs: number
  activeProducts: number
  /** Pourcentage (0-100) de champs de profil fournisseur renseignés. */
  profileCompleteness: number
  /** Produits publiés sans image ou sans nom/description en fr et en. */
  productQuality: ProductQualityCounts
}

/**
 * Chaque bloc n'est présent que si le type de l'organisation courante le
 * justifie (`buyer`/`both` → `buyer`, `supplier`/`both` → `supplier`).
 */
export type DashboardType = {
  buyer?: BuyerDashboardType
  supplier?: SupplierDashboardType
}

/**
 * Tableaux de bord personnalisables : celui de l'organisation (`dashboard.show`)
 * et l'accueil du back-office (`admin.dashboard`).
 */
export const DASHBOARD_KINDS = ['admin', 'organization'] as const
export type DashboardKind = (typeof DASHBOARD_KINDS)[number]

export const ADMIN_DASHBOARD_WIDGETS = [
  'counters',
  'platformHealth',
  'queueHealth',
  'kpis',
] as const
export type AdminDashboardWidget = (typeof ADMIN_DASHBOARD_WIDGETS)[number]

export const ORGANIZATION_DASHBOARD_WIDGETS = ['buyerSummary', 'supplierSummary'] as const
export type OrganizationDashboardWidget = (typeof ORGANIZATION_DASHBOARD_WIDGETS)[number]

export type DashboardWidgetKey = AdminDashboardWidget | OrganizationDashboardWidget

/** Un widget dans la disposition d'un utilisateur : l'ordre du tableau est l'ordre d'affichage. */
export type DashboardWidgetState<Key extends DashboardWidgetKey = DashboardWidgetKey> = {
  key: Key
  visible: boolean
}

/** Entrée de `resolveDashboardLayout`. */
export interface ResolveDashboardLayoutInput {
  kind: DashboardKind
  /** Widgets auxquels l'utilisateur a droit (permission, type d'organisation). */
  available: readonly DashboardWidgetKey[]
  /** Disposition enregistrée, `null` si l'utilisateur n'a jamais personnalisé. */
  saved: readonly DashboardWidgetState[] | null
}

/** Entrée de `mergeDashboardLayout`. */
export interface MergeDashboardLayoutInput {
  kind: DashboardKind
  /** Disposition déjà enregistrée, `null` s'il n'y en a pas. */
  saved: readonly DashboardWidgetState[] | null
  /** Disposition envoyée par le panneau « Personnaliser ». */
  submitted: readonly DashboardWidgetState[]
}
