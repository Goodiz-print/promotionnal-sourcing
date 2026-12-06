import { SEARCH_MIN_QUERY_LENGTH } from '../types/search.js'
import {
  SEARCH_EXPANDED_FROM_PARAM,
  SEARCH_INTERPRET_PARAM,
} from '../types/search_interpretation.js'

/** Base factice : seuls le chemin et la query string des URL relatives nous intéressent. */
const BASE = 'http://local'

/** Paramètre d'URL du terme cherché dans le catalogue. */
const SEARCH_PARAM = 'search'

/** Paramètre de pagination : remis à zéro à chaque nouvelle recherche. */
const PAGE_PARAM = 'page'

/** Terme nettoyé (espaces de bord retirés, espaces internes compactés). */
export function normalizeSearchTerm(term: string | null | undefined): string {
  return (term ?? '').trim().replace(/\s+/g, ' ')
}

/** Le terme est-il assez long pour lancer une recherche pendant la frappe ? */
export function isSearchableTerm(term: string | null | undefined): boolean {
  return normalizeSearchTerm(term).length >= SEARCH_MIN_QUERY_LENGTH
}

/** Terme de recherche porté par une URL du catalogue (chaîne vide s'il n'y en a pas). */
export function searchTermFromUrl(url: string): string {
  return normalizeSearchTerm(new URL(url, BASE).searchParams.get(SEARCH_PARAM))
}

/**
 * URL du catalogue pour un nouveau terme, **en conservant** les filtres et le tri
 * déjà présents dans l'URL courante : seuls le terme et la page changent (une
 * nouvelle recherche repart de la première page). Terme vide : le paramètre est
 * retiré. Renvoie une URL relative (chemin + query string).
 *
 * `interpret` (validation d'une phrase, jamais pendant la frappe) ajoute
 * `interpret=1` : le serveur extrait alors les filtres de la phrase puis redirige
 * vers l'URL qui les porte — le paramètre ne reste jamais dans l'URL affichée.
 *
 * Un nouveau terme n'est plus la recherche élargie d'une demande vague : la phrase
 * d'origine (`expandedFrom`) quitte l'URL.
 */
export function catalogueUrlWithSearch(
  currentUrl: string,
  term: string,
  interpret = false
): string {
  const url = new URL(currentUrl, BASE)
  const normalized = normalizeSearchTerm(term)

  url.searchParams.delete(PAGE_PARAM)
  if (normalized) url.searchParams.set(SEARCH_PARAM, normalized)
  else url.searchParams.delete(SEARCH_PARAM)
  url.searchParams.delete(SEARCH_INTERPRET_PARAM)
  url.searchParams.delete(SEARCH_EXPANDED_FROM_PARAM)
  if (interpret && normalized) url.searchParams.set(SEARCH_INTERPRET_PARAM, '1')

  const query = url.searchParams.toString()
  return query ? `${url.pathname}?${query}` : url.pathname
}

/**
 * Index de l'option active après une flèche haut / bas dans une liste de `count`
 * options : boucle aux extrémités, `-1` (aucune option) quand la liste est vide.
 * Depuis « aucune option », bas va à la première, haut à la dernière.
 */
export function nextActiveIndex(current: number, delta: 1 | -1, count: number): number {
  if (count <= 0) return -1
  if (current < 0) return delta === 1 ? 0 : count - 1
  return (current + delta + count) % count
}
