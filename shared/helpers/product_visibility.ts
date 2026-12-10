import { latestDecisionIsRejectedSql } from './moderation.js'
import type {
  ProductVisibilityChanges,
  ProductVisibilityInput,
  ProductVisibilityRow,
  ProductVisibilityScope,
} from '../types/product_visibility.js'

/**
 * Règle de visibilité publique d'un produit (#337) : publié par son
 * fournisseur, d'une fiche rattachée à une organisation (#240) ni archivée ni
 * rejetée, et pas rejeté lui-même par la modération (#54). Une cible sans
 * décision de modération (`pending`) reste visible.
 */
export function isProductPubliclyVisible(input: ProductVisibilityInput): boolean {
  const organizationIsLive =
    input.hasOrganization && !input.organizationArchived && !input.organizationRejected
  return input.isActive && organizationIsLive && !input.productRejected
}

/**
 * Produits dont la visibilité stockée diffère de la règle : seuls ceux-là sont
 * réécrits (un recalcul sans changement n'écrit rien).
 */
export function planVisibilityChanges(
  rows: readonly ProductVisibilityRow[]
): ProductVisibilityChanges {
  const stale = rows.filter((row) => isProductPubliclyVisible(row) !== row.stored)
  return {
    show: stale.filter((row) => !row.stored).map((row) => row.id),
    hide: stale.filter((row) => row.stored).map((row) => row.id),
  }
}

/** Faits de visibilité lus par `productVisibilityInputSql` (colonnes snake_case). */
export function toProductVisibilityInput(
  raw: Record<string, unknown>,
  isActive: boolean
): ProductVisibilityInput {
  return {
    isActive,
    hasOrganization: raw.has_organization === true,
    organizationArchived: raw.organization_archived === true,
    organizationRejected: raw.organization_rejected === true,
    productRejected: raw.product_rejected === true,
  }
}

/** Ligne lue par `productVisibilityRowsSql` (colonnes snake_case). */
export function toProductVisibilityRow(raw: Record<string, unknown>): ProductVisibilityRow {
  return {
    ...toProductVisibilityInput(raw, raw.is_active === true),
    id: Number(raw.id),
    stored: raw.stored === true,
  }
}

/** Faits de visibilité liés à l'organisation de la fiche `s` (jointe en `o`). */
const ORGANIZATION_FACTS_SQL = `o.id IS NOT NULL AS has_organization,
  o.archived_at IS NOT NULL AS organization_archived,
  ${latestDecisionIsRejectedSql('organization', 'o.id')} AS organization_rejected`

/** Filtre SQL de chaque périmètre de recalcul (paramètres liés par `?`). */
const SCOPE_FILTERS: Record<ProductVisibilityScope, string> = {
  products: 'p.id = ANY(?)',
  supplier: 'p.supplier_id = ?',
  organization: 's.organization_id = ?',
  batch: 'p.id > ? ORDER BY p.id LIMIT ?',
}

/**
 * Requête des produits d'un périmètre avec leur visibilité stockée et les faits
 * qui la décident. Paramètres : un tableau d'identifiants (`products`), un
 * identifiant (`supplier`, `organization`), ou la borne puis la taille du lot
 * (`batch`, par identifiant croissant).
 */
export function productVisibilityRowsSql(scope: ProductVisibilityScope): string {
  return `SELECT p.id, p.is_publicly_visible AS stored, p.is_active,
  ${ORGANIZATION_FACTS_SQL},
  ${latestDecisionIsRejectedSql('product', 'p.id')} AS product_rejected
FROM products p
JOIN suppliers s ON s.id = p.supplier_id
LEFT JOIN organizations o ON o.id = s.organization_id
WHERE ${SCOPE_FILTERS[scope]}`
}

/**
 * Requête des faits de visibilité d'un produit en cours d'écriture, à partir de
 * sa fiche fournisseur (paramètre : `supplier_id`). `productId` est `null` pour
 * un produit pas encore inséré (aucune décision de modération possible) ; sinon
 * un identifiant numérique, jamais une entrée utilisateur.
 */
export function productVisibilityInputSql(productId: number | null): string {
  const productRejected =
    productId === null
      ? 'false'
      : latestDecisionIsRejectedSql('product', String(Math.trunc(productId)))
  return `SELECT ${ORGANIZATION_FACTS_SQL},
  ${productRejected} AS product_rejected
FROM suppliers s
LEFT JOIN organizations o ON o.id = s.organization_id
WHERE s.id = ?`
}
