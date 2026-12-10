import type { ApplicationService } from '@adonisjs/core/types'
import searchConfig from '#config/search'
import SearchEngine from '#services/search/search_engine'
import MeilisearchEngine from '#services/search/meilisearch_engine'
import NullSearchEngine from '#services/search/null_search_engine'
import AdminProductSearchEngine from '#services/search/admin_product_search_engine'
import MeilisearchAdminProductEngine from '#services/search/meilisearch_admin_product_engine'
import NullAdminProductSearchEngine from '#services/search/null_admin_product_search_engine'

/**
 * Lie les abstractions `SearchEngine` (index public) et
 * `AdminProductSearchEngine` (index du back-office, #340) : Meilisearch quand
 * `MEILISEARCH_HOST` est défini, moteur inerte sinon (dev, test, CI).
 * Singletons : le client HTTP et la garantie de l'index ne sont initialisés
 * qu'une fois ; le client n'est créé qu'au premier appel, donc sans effet quand
 * la recherche est désactivée.
 */
export default class SearchProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton(SearchEngine, async (resolver) => {
      return resolver.make(searchConfig.enabled ? MeilisearchEngine : NullSearchEngine)
    })
    this.app.container.singleton(AdminProductSearchEngine, async (resolver) => {
      return resolver.make(
        searchConfig.enabled ? MeilisearchAdminProductEngine : NullAdminProductSearchEngine
      )
    })
  }

  /** Un réglage ignoré en silence fausserait le classement sans que rien ne le dise. */
  async ready() {
    if (!searchConfig.scoreDistributionMisconfigured) return
    const logger = await this.app.container.make('logger')
    logger.warn(
      'SEARCH_EMBEDDER_SCORE_MEAN et SEARCH_EMBEDDER_SCORE_SIGMA doivent être définies ensemble (sigma > 0) : valeurs ignorées'
    )
  }
}
