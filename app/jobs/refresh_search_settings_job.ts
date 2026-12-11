import { inject } from '@adonisjs/core'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUES } from '#shared/types/queue'
import logger from '@adonisjs/core/services/logger'
import SearchEngine from '#services/search/search_engine'

/**
 * Rafraichit les reglages de l'index de recherche (#165) : reapplique
 * notamment les synonymes derives du referentiel.
 *
 * Dispatche par `SearchSyncService.queueSettings()` quand un nom ou un synonyme
 * du referentiel change (categorie, valeur d'attribut, certification, technique
 * de marquage). Les attributs filtrables (`attributes.<slug>`) n'en dependent
 * plus : un motif statique les couvre tous.
 *
 * **Idempotent** : les reglages sont recalcules depuis PostgreSQL a chaque
 * execution. No-op si l'index n'existe pas encore.
 *
 * NB : pas d'import statique de modele Lucid (regle CLAUDE.md) — le moteur
 * est injecte par le constructeur et n'importe pas de modele directement.
 */
@inject()
export default class RefreshSearchSettingsJob extends Job<{}> {
  static options: JobOptions = {
    queue: QUEUES.default,
    // Timeout : Meilisearch.
    timeout: '5m',
    maxRetries: 3,
  }

  constructor(private engine: SearchEngine) {
    super()
  }

  async execute() {
    if (!this.engine.enabled) return

    await this.engine.refreshSettings()
    logger.info('search settings refreshed')
  }

  async failed(error: Error) {
    logger.error({ err: error }, 'search settings refresh failed')
  }
}
