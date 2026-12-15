import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUES } from '#shared/types/queue'
import logger from '@adonisjs/core/services/logger'
import app from '@adonisjs/core/services/app'

interface SearchRunPayload {
  /** Identifiant de la ligne `search_runs` à exécuter. */
  runId: number
  /** Tâche de fond du bandeau admin (absente pour les anciens jobs en file). */
  taskId?: number
}

/**
 * Réindexation ou évaluation de la recherche demandée depuis le back-office
 * (#176). L'avancement et le résultat sont écrits sur la ligne `search_runs` ;
 * pas de nouvel essai automatique (l'admin relance depuis l'écran) et un rejeu
 * du job est sans effet une fois l'opération prise en charge.
 *
 * `AdminSearchService` importe le modèle `Product` : un job est chargé au boot de
 * la queue, avant le service `hash` (voir la règle DI de `CLAUDE.md`). Le service
 * est donc importé et résolu dans `execute()` uniquement.
 */
export default class SearchRunJob extends Job<SearchRunPayload> {
  static options: JobOptions = {
    queue: QUEUES.bulk,
    // Pas de timeout : réindexation ou évaluation complète, durée non bornée.
    timeout: 0,
    maxRetries: 0,
  }

  async execute() {
    const { default: AdminSearchService } = await import('#services/admin_search_service')
    const service = await app.container.make(AdminSearchService)
    await service.execute(this.payload.runId, this.payload.taskId)
  }

  async failed(error: Error) {
    const { runId, taskId } = this.payload
    logger.error({ err: error, runId, taskId }, 'search run job failed')
    // L'échec est géré par execute() ; ici seulement si le job échoue avant d'appeler execute.
    if (taskId) {
      const { default: BackgroundTaskService } = await import('#services/background_task_service')
      const tasks = await app.container.make(BackgroundTaskService)
      await tasks.fail(taskId, error.message)
    }
  }
}
