import { computed, ref } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { urlFor } from '~/client'
import {
  addRecentSearch,
  parseRecentSearches,
  toSearchTerms,
} from '#shared/helpers/recent_searches'
import {
  RECENT_SEARCHES_STORAGE_KEY,
  type SearchSuggestionsType,
} from '#shared/types/search_suggestion'

const NONE: SearchSuggestionsType = { authenticated: false, recent: [], popular: [] }

/**
 * Lecture JSON des suggestions (GET, sans CSRF ni mutation). Étape à effet du
 * composable, pas un utilitaire. Une réponse en erreur, d'une autre forme, ou une
 * panne réseau vaut « aucune suggestion » : la barre reste utilisable.
 */
async function fetchSuggestions(url: string): Promise<SearchSuggestionsType> {
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' } })
    if (!response.ok) return NONE
    const body: Partial<SearchSuggestionsType> | null = await response.json()
    return {
      authenticated: Boolean(body?.authenticated),
      recent: toSearchTerms(body?.recent),
      popular: toSearchTerms(body?.popular),
    }
  } catch {
    return NONE
  }
}

/**
 * Accès au `localStorage`, jamais pendant le setup (rendu serveur) et jamais
 * bloquant : navigation privée, quota ou stockage désactivé ne cassent rien.
 */
function readStored(): string[] {
  try {
    return parseRecentSearches(window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY))
  } catch {
    return []
  }
}

function writeStored(terms: string[]) {
  try {
    if (terms.length === 0) window.localStorage.removeItem(RECENT_SEARCHES_STORAGE_KEY)
    else window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(terms))
  } catch {
    // Stockage indisponible : les recherches récentes ne sont simplement pas gardées.
  }
}

/**
 * Suggestions de la barre de recherche vide : recherches **récentes** (journal
 * du serveur pour un utilisateur connecté, `localStorage` pour un anonyme) et
 * recherches **populaires**. Chargées à la première ouverture de la barre.
 */
export function useSearchSuggestions(locale: () => string) {
  const page = usePage()
  const recent = ref<string[]>([])
  const popular = ref<string[]>([])
  const authenticated = computed(() => Boolean(page.props.user))
  /** Tous les termes proposés, dans l'ordre d'affichage (navigation au clavier). */
  const terms = computed(() => [...recent.value, ...popular.value])
  let loaded = false

  async function load() {
    if (loaded) return
    loaded = true
    if (!authenticated.value) recent.value = readStored()

    const suggestions = await fetchSuggestions(urlFor('search.suggestions', { locale: locale() }))
    if (authenticated.value) recent.value = addAll(suggestions.recent, recent.value)
    popular.value = suggestions.popular.filter((term) => !recent.value.includes(term))
  }

  /** Recherche validée : elle passe en tête des récentes (et du navigateur, pour un anonyme). */
  function remember(term: string) {
    recent.value = addRecentSearch(authenticated.value ? recent.value : readStored(), term)
    popular.value = popular.value.filter((candidate) => !recent.value.includes(candidate))
    if (!authenticated.value) writeStored(recent.value)
  }

  /** Efface les recherches récentes du navigateur (anonyme : le journal n'est pas concerné). */
  function clearRecent() {
    recent.value = []
    writeStored([])
  }

  return { recent, popular, terms, authenticated, load, remember, clearRecent }
}

/** Termes du journal, précédés de ceux validés depuis l'ouverture de la page. */
function addAll(fromServer: string[], pending: string[]): string[] {
  return [...pending].reverse().reduce((list, term) => addRecentSearch(list, term), fromServer)
}
