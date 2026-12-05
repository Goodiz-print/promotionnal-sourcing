import { foldForSearch } from './option_filter.js'
import type { SupplierFacetType, SupplierFacetView } from '../types/supplier.js'

/**
 * Fournisseurs à proposer dans la facette : les `limit` qui ont le plus de
 * produits correspondants, plus ceux déjà cochés (pour pouvoir les décocher).
 */
export function facetSupplierIds(
  counts: Record<string, number>,
  selectedIds: readonly number[],
  limit: number
): number[] {
  const top = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .toSorted(([, a], [, b]) => b - a)
    .slice(0, limit)
    .map(([id]) => Number(id))
  return [...new Set([...top, ...selectedIds])]
}

/**
 * Options de la facette, du plus fourni au moins fourni puis par nom. `counts`
 * `null` : pas de compteurs (moteur indisponible), ordre par nom seul. Un
 * identifiant sans nom (fiche masquée ou supprimée) n'est pas proposé.
 */
export function buildSupplierFacets(
  names: Record<number, string>,
  counts: Record<string, number> | null
): SupplierFacetType[] {
  return Object.entries(names)
    .map(([id, name]) => ({
      id: Number(id),
      name,
      count: counts ? (counts[id] ?? 0) : null,
    }))
    .toSorted((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.name.localeCompare(b.name))
}

/**
 * Fournisseurs à afficher dans la facette. Avec des compteurs, ceux sans produit
 * sont écartés, sauf s'ils sont cochés (pour pouvoir les décocher). Sans
 * recherche : les `limit` premiers, plus ceux cochés. Avec une recherche : tous
 * ceux dont le nom la contient, sans tenir compte des accents ni de la casse.
 * `searchable` : la liste dépasse `limit`, le champ de recherche a un intérêt.
 */
export function visibleSupplierFacets(
  suppliers: readonly SupplierFacetType[],
  view: SupplierFacetView
): { suppliers: SupplierFacetType[]; searchable: boolean } {
  const selected = new Set(view.selectedIds)
  const candidates = suppliers.filter(
    ({ id, count }) => count === null || count > 0 || selected.has(id)
  )
  const needle = foldForSearch(view.query)
  const shown =
    needle === ''
      ? candidates.filter(({ id }, index) => index < view.limit || selected.has(id))
      : candidates.filter(({ name }) => foldForSearch(name).includes(needle))
  return { suppliers: shown, searchable: candidates.length > view.limit }
}
