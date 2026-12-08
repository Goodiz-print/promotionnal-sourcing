import type { PlatformRole } from './user.js'

/**
 * Compteurs du tableau de bord `/admin`. Les organisations archivées sont
 * comptées à part (`archivedOrganizations`) et exclues de `organizations`.
 */
export type AdminDashboardStats = {
  organizations: number
  archivedOrganizations: number
  users: number
  products: number
  rfqs: number
  /** Éléments en attente de modération (organisations fournisseurs + produits). */
  pendingModeration: number
  /** Inscriptions agence à revoir (motifs de revue non levés, agence non archivée). */
  pendingAgencyReviews: number
  /** Fiches fournisseur importées en attente de rattachement, donc non publiées (#240). */
  pendingSupplierLinks: number
  /**
   * Alertes qualité produit, `null` pour un rôle sans `products.view` (ni
   * calculées ni envoyées). Produits publiés sans image (galerie vide ou
   * variante active sans image).
   */
  productsMissingImage: number | null
  /** Produits publiés sans nom ou description en fr et en (`null` : cf. ci-dessus). */
  productsMissingTranslation: number | null
  /** Produits publiés ayant au moins l'un des deux manques, chacun compté une fois. */
  productsWithQualityIssues: number | null
}

/** Options du calcul des compteurs du back-office. */
export interface AdminDashboardStatsOptions {
  /** Le rôle peut-il voir les produits (`products.view`) ? Sinon, pas d'alertes qualité. */
  withProductQuality: boolean
}

// Extended AdminUserFilters with all index filters are in './admin_user.js'.
// Legacy type kept for existing code compatibility:
export type AdminUserFilters = {
  /** Recherche partielle, insensible à la casse, sur l'email. `null` = aucune. */
  search: string | null
}

export type AdminUserListItem = {
  id: number
  email: string
  fullName: string | null
  platformRole: PlatformRole
  emailVerified: boolean
  organizationsCount: number
  lastLoginAt: string | null
  suspendedAt: string | null
  createdAt: string
}

/**
 * Données de l'écran Utilisateurs nécessaires à la gestion des rôles
 * plateforme. `canManageRoles` ne pilote que l'affichage : le serveur
 * re-vérifie le droit `roles.manage`.
 */
export type AdminUsersRolesProps = {
  canManageRoles: boolean
  /** Compte de l'utilisateur connecté : il ne peut pas changer son propre rôle. */
  currentUserId: number
}
