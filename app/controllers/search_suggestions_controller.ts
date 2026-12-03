import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import SearchSuggestionService from '#services/search_suggestion_service'
import type { SearchSuggestionsType } from '#shared/types/search_suggestion'

/**
 * Suggestions de la barre de recherche vide : recherches récentes de
 * l'utilisateur connecté et recherches populaires dans la langue de l'interface.
 * Lecture seule en JSON, sans authentification requise (la barre vit dans la
 * topbar de toutes les pages) : un anonyme ne reçoit que les populaires.
 */
@inject()
export default class SearchSuggestionsController {
  constructor(private suggestions: SearchSuggestionService) {}

  async show({ auth, i18n }: HttpContext): Promise<SearchSuggestionsType> {
    const user = auth.user
    const [recent, popular] = await Promise.all([
      user ? this.suggestions.recent(user.id) : [],
      this.suggestions.popular(i18n.locale),
    ])
    return { authenticated: Boolean(user), recent, popular }
  }
}
