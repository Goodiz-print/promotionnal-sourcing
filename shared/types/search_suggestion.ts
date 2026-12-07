/**
 * Suggestions montrées à l'ouverture de la barre de recherche vide (lot 2) :
 * recherches récentes du visiteur et recherches populaires de la plateforme.
 */

/** Nombre de recherches récentes et de recherches populaires proposées. */
export const SEARCH_SUGGESTION_LIMIT = 5

/** Clé `localStorage` des recherches récentes d'un visiteur anonyme. */
export const RECENT_SEARCHES_STORAGE_KEY = 'search:recent'

/** Fenêtre d'observation des recherches populaires. */
export const POPULAR_SEARCH_WINDOW_DAYS = 30

/**
 * Nombre minimal de **visiteurs distincts** (compte, ou session pour un anonyme)
 * pour qu'un terme soit « populaire » :
 * un terme saisi par une ou deux personnes (qui peut contenir une donnée
 * personnelle) n'est jamais montré aux autres.
 */
export const POPULAR_SEARCH_MIN_SESSIONS = 5

/** Nombre de termes populaires conservés par langue dans l'agrégat. */
export const POPULAR_SEARCHES_KEPT = 20

/** Réponse de `GET /:locale/search/suggestions`. */
export interface SearchSuggestionsType {
  /**
   * Visiteur connecté : ses recherches récentes viennent du journal (`recent`).
   * Anonyme : `recent` est vide, la barre lit celles du navigateur (`localStorage`).
   */
  authenticated: boolean
  recent: string[]
  popular: string[]
}
