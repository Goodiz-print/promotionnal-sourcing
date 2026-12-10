import { distinctValues } from './search_document.js'
import type {
  AdminProductSearchChildRow,
  AdminProductSearchDocument,
  AdminProductSearchRows,
} from '../types/admin_product.js'

/** Valeurs des lignes filles, regroupées par produit et dédoublonnées. */
export function valuesByProduct(
  rows: readonly AdminProductSearchChildRow[]
): Map<number, string[]> {
  const groups = Map.groupBy(rows, (row) => row.product_id)
  return new Map(
    [...groups.entries()].map(([id, group]) => [id, distinctValues(group.map((row) => row.value))])
  )
}

/**
 * Documents de l'index admin (#340) d'un lot de produits, à partir des lignes
 * lues en base : noms traduits et SKU dédoublonnés, valeurs vides écartées.
 * Reconstruits depuis la base à chaque passage, dans l'ordre des produits.
 */
export function toAdminProductSearchDocuments(
  rows: AdminProductSearchRows
): AdminProductSearchDocument[] {
  const names = valuesByProduct(rows.names)
  const skus = valuesByProduct(rows.skus)
  return rows.products.map((product) => ({
    id: product.id,
    slug: product.slug,
    reference: product.reference,
    supplierReference: product.supplier_reference,
    names: names.get(product.id) ?? [],
    skus: skus.get(product.id) ?? [],
  }))
}

/**
 * Identifiants d'un lot absents des documents produits : des produits
 * supprimés, à retirer de l'index.
 */
export function missingDocumentIds(
  ids: readonly number[],
  documents: readonly { id: number }[]
): number[] {
  const present = new Set(documents.map((document) => document.id))
  return ids.filter((id) => !present.has(id))
}
