/**
 * Visibilité publique d'un produit (#337), stockée dans
 * `products.is_publicly_visible` et recalculée à chaque événement qui la change
 * (`ProductVisibilityService`).
 */

/** Faits qui décident de la visibilité publique d'un produit. */
export interface ProductVisibilityInput {
  /** Produit publié par son fournisseur (`products.is_active`). */
  isActive: boolean
  /** La fiche fournisseur est rattachée à une organisation (#240). */
  hasOrganization: boolean
  /** L'organisation est archivée (#54). */
  organizationArchived: boolean
  /** La dernière décision de modération de l'organisation est un rejet (#54). */
  organizationRejected: boolean
  /** La dernière décision de modération du produit est un rejet (#54). */
  productRejected: boolean
}

/** Un produit, sa visibilité stockée et les faits qui la décident. */
export interface ProductVisibilityRow extends ProductVisibilityInput {
  id: number
  /** Valeur actuelle de `products.is_publicly_visible`. */
  stored: boolean
}

/** Produits dont la visibilité stockée doit changer. */
export interface ProductVisibilityChanges {
  /** Produits à rendre visibles (`is_publicly_visible` à `true`). */
  show: number[]
  /** Produits à masquer (`is_publicly_visible` à `false`). */
  hide: number[]
}

/**
 * Périmètre d'un recalcul : des produits, les produits d'une fiche
 * fournisseur, ceux d'une organisation, ou une tranche du catalogue (produits
 * d'identifiant supérieur à une borne, par lots).
 */
export type ProductVisibilityScope = 'products' | 'supplier' | 'organization' | 'batch'

/**
 * Lecture d'un périmètre de recalcul (`ProductVisibilityService`) : ses
 * paramètres SQL et, dans la transaction d'une écriture, son client. Côté
 * serveur uniquement (types Lucid importés en type, effacés à la compilation).
 */
export interface ProductVisibilityQuery {
  scope: ProductVisibilityScope
  bindings: import('@adonisjs/lucid/types/querybuilder').StrictValues[]
  client?: import('@adonisjs/lucid/types/database').QueryClientContract
}

/** Bilan d'un recalcul complet (`product:refresh-visibility`). */
export interface ProductVisibilityRefreshResult {
  /** Produits examinés. */
  checked: number
  /** Produits dont la visibilité stockée a changé. */
  changed: number
}

/** Produit en cours d'écriture dont on calcule la visibilité (hook du modèle). */
export interface ProductVisibilityTarget {
  /** `null` tant que le produit n'est pas inséré. */
  id: number | null
  supplierId: number
  isActive: boolean
}
