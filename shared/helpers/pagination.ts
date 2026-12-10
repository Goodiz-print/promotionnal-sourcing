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

/** Plafond du numéro de page : au-delà, l'OFFSET SQL n'a plus de sens (et peut déborder). */
export const MAX_PAGE = 100_000

/** Numéro de page d'une query string : entier entre 1 et `MAX_PAGE`, sinon la première page. */
export function parsePageParam(raw: unknown): number {
  const page = Number.parseInt(String(raw ?? ''), 10)
  if (!Number.isInteger(page) || page < 1) return 1
  return Math.min(page, MAX_PAGE)
}

/** Recherche saisie : texte rogné, `null` quand elle est vide. */
export function parseSearchParam(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const search = raw.trim().slice(0, 100)
  return search || null
}

/** Page d'un paginator : de quoi savoir si la page demandée dépasse la dernière. */
interface PageInfo {
  total: number | string
  lastPage: number
}

/** Requête paginable (Lucid) : clonable, et paginée page par page. */
interface PageableQuery {
  clone: () => { paginate: (page: number, perPage: number) => Promise<unknown> }
  paginate: (page: number, perPage: number) => Promise<unknown>
}

/**
 * Page demandée, ramenée à la dernière quand elle la dépasse : un signet ou un
 * lien périmé affiche la fin de la liste, pas un faux « aucun résultat ».
 */
export async function paginateClamped<Q extends PageableQuery>(
  query: Q,
  page: number,
  perPage: number
): Promise<Awaited<ReturnType<Q['paginate']>>> {
  type Result = Awaited<ReturnType<Q['paginate']>>
  const requested = (await query.clone().paginate(page, perPage)) as Result & PageInfo
  if (Number(requested.total) === 0 || page <= requested.lastPage) return requested
  return (await query.paginate(clampPage(page, requested.lastPage), perPage)) as Result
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
