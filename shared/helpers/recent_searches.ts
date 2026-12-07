import { SEARCH_MAX_QUERY_LENGTH } from '../types/search.js'
import { SEARCH_SUGGESTION_LIMIT } from '../types/search_suggestion.js'
import { normalizeSearchTerm } from './search_bar.js'

/**
 * Liste de termes de recherche tirée d'une valeur de provenance incertaine
 * (stockage du navigateur, réponse réseau) : seules les chaînes non vides sont
 * gardées, nettoyées, dédoublonnées et bornées en longueur.
 */
export function toSearchTerms(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const terms = raw
    .filter((term): term is string => typeof term === 'string')
    .map((term) => normalizeSearchTerm(term).slice(0, SEARCH_MAX_QUERY_LENGTH))
    .filter((term) => term !== '')
  return [...new Set(terms)]
}

/**
 * Recherches récentes relues du navigateur (`localStorage`) : la valeur stockée
 * peut être absente, corrompue ou écrite par une autre version — tout ce qui
 * n'est pas une liste de chaînes non vides est ignoré.
 */
export function parseRecentSearches(raw: string | null | undefined): string[] {
  if (!raw) return []
  try {
    return toSearchTerms(JSON.parse(raw)).slice(0, SEARCH_SUGGESTION_LIMIT)
  } catch {
    return []
  }
}

/**
 * Liste après une nouvelle recherche : le terme passe en tête, sans doublon (à
 * la casse près), bornée à `limit`. Un terme vide ne change rien.
 */
export function addRecentSearch(
  recent: readonly string[],
  term: string,
  limit: number = SEARCH_SUGGESTION_LIMIT
): string[] {
  const added = normalizeSearchTerm(term)
  if (!added) return [...recent]
  const others = recent.filter((existing) => existing.toLowerCase() !== added.toLowerCase())
  return [added, ...others].slice(0, limit)
}

/**
 * Recherches récentes d'un utilisateur connecté : celles du journal (`fromServer`,
 * la plus récente d'abord), précédées de celles validées depuis l'ouverture de la
 * page (`pending`, la plus récente d'abord) que le journal, écrit de façon
 * asynchrone, ne contient peut-être pas encore.
 */
export function mergeRecentSearches(
  fromServer: readonly string[],
  pending: readonly string[],
  limit: number = SEARCH_SUGGESTION_LIMIT
): string[] {
  return [...pending]
    .reverse()
    .reduce<string[]>((list, term) => addRecentSearch(list, term, limit), [...fromServer])
}
