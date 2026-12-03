import { SEARCH_MAX_QUERY_LENGTH } from '../types/search.js'
import { SEARCH_SUGGESTION_LIMIT } from '../types/search_suggestion.js'
import { normalizeSearchTerm } from './search_bar.js'

/**
 * Recherches récentes relues du navigateur (`localStorage`) : la valeur stockée
 * peut être absente, corrompue ou écrite par une autre version — tout ce qui
 * n'est pas une liste de chaînes non vides est ignoré.
 */
export function parseRecentSearches(raw: string | null | undefined): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const terms = parsed
      .filter((term): term is string => typeof term === 'string')
      .map((term) => normalizeSearchTerm(term).slice(0, SEARCH_MAX_QUERY_LENGTH))
      .filter((term) => term !== '')
    return [...new Set(terms)].slice(0, SEARCH_SUGGESTION_LIMIT)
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
