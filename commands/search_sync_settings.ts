import { inject } from '@adonisjs/core'
import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import SearchEngine from '#services/search/search_engine'

/**
 * Réapplique les réglages de l'index de recherche (attributs filtrables dont le
 * motif `attributes.*`, synonymes, embedders) **sans réindexer** :
 * `node ace search:sync-settings`.
 *
 * Lancée à la fin de chaque déploiement (`.github/workflows/deploy.yml`), pour
 * qu'un réglage changé dans le code atteigne l'index sans attendre la première
 * écriture d'un processus. Idempotente : sans effet si rien n'a changé, ni si
 * l'index n'existe pas encore (`search:reindex` le créera avec ses réglages).
 */
export default class SearchSyncSettings extends BaseCommand {
  static commandName = 'search:sync-settings'
  static description = "Réapplique les réglages de l'index de recherche, sans réindexer"

  static options: CommandOptions = {
    startApp: true,
  }

  @inject()
  async run(engine: SearchEngine) {
    if (!engine.enabled) {
      this.logger.warning('MEILISEARCH_HOST est absent : aucun réglage à synchroniser.')
      return
    }

    try {
      // Attend la fin de la tâche du moteur : un refus lève ici.
      await engine.refreshSettings()
    } catch (error) {
      this.logger.error(`Réglages refusés par le moteur de recherche : ${String(error)}`)
      this.exitCode = 1
      return
    }
    this.logger.success("Réglages de l'index de recherche synchronisés.")
  }
}
