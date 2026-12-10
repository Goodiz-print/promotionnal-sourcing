import type { PaginationMeta } from '../types/pagination.js'

/** Paginator Lucid (`total`, `perPage`, `currentPage`, `lastPage`) réduit à ce que reçoit le frontend. */
export function toPaginationMeta(meta: {
  total: number | string
  perPage: number
  currentPage: number
  lastPage: number
}): PaginationMeta {
  return {
    total: Number(meta.total),
    perPage: meta.perPage,
    currentPage: meta.currentPage,
    lastPage: Math.max(1, meta.lastPage),
  }
}

/** Page à afficher : celle demandée, ramenée à la dernière quand elle la dépasse. */
export function clampPage(requested: number, lastPage: number): number {
  return Math.min(requested, Math.max(1, lastPage))
}

/** Taille de page des listes applicatives (demandes, devis). */
export const LIST_PER_PAGE = 20

/** Taille de page des produits sur la fiche d'un fournisseur (grille de cartes). */
export const SUPPLIER_PRODUCTS_PER_PAGE = 24

/** Numéro de page d'une query string : entier ≥ 1, sinon la première page. */
export function parsePageParam(raw: unknown): number {
  const page = Number.parseInt(String(raw ?? ''), 10)
  return Number.isInteger(page) && page >= 1 ? page : 1
}

/** Paginator Lucid → enveloppe `{ data, meta }` reçue par le frontend. */
export function toPaginated<T, U>(
  paginator: {
    all: () => T[]
    total: number | string
    perPage: number
    currentPage: number
    lastPage: number
  },
  map: (row: T) => U
): { data: U[]; meta: PaginationMeta } {
  return { data: paginator.all().map(map), meta: toPaginationMeta(paginator) }
}

/** Query string d'une page de liste : les filtres posés, plus `page` dès la deuxième page. */
export function pageQuery(
  query: Record<string, string>,
  page: number
): Record<string, string | number> {
  return page > 1 ? { ...query, page } : query
}
