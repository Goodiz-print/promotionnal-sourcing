import { inject } from '@adonisjs/core'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUES } from '#shared/types/queue'
import logger from '@adonisjs/core/services/logger'
import SearchSuggestionService from '#services/search_suggestion_service'

/**
 * Recalcul quotidien des recherches populaires (lot 2) à partir du journal des
 * recherches : cf. `SearchSuggestionService#refreshPopular` et `start/scheduler.ts`.
 * Pas d'import de modèle Lucid (les jobs sont chargés au boot) : le service passe
 * par `db`.
 */
@inject()
export default class RefreshPopularSearchesJob extends Job {
  static options: JobOptions = {
    queue: QUEUES.default,
    maxRetries: 3,
  }

  constructor(private suggestions: SearchSuggestionService) {
    super()
  }

  async execute() {
    const kept = await this.suggestions.refreshPopular()
    logger.info({ kept }, 'popular searches refreshed')
  }

  async failed(error: Error) {
    logger.error({ err: error }, 'refresh popular searches failed')
  }
}
