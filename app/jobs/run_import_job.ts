import { inject } from '@adonisjs/core'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUES } from '#shared/types/queue'
import logger from '@adonisjs/core/services/logger'
import BackgroundTaskService from '#services/background_task_service'
import ImportRunner from '#services/import_runner'
import type { RunImportPayload } from '#shared/types/admin_import'

/**
 * Traite un import en masse (#170). Pas de nouvel essai automatique : un import
 * qui échoue est relancé à la main depuis le back-office, avec son historique.
 * Pas d'import de modèle Lucid : les jobs sont chargés au boot de la queue.
 */
@inject()
export default class RunImportJob extends Job<RunImportPayload> {
  static options: JobOptions = {
    queue: QUEUES.bulk,
    // Pas de timeout : un import de milliers de lignes a une durée non bornée.
    timeout: 0,
    maxRetries: 0,
    removeOnFail: { age: '30d' },
  }

  constructor(
    private runner: ImportRunner,
    private tasks: BackgroundTaskService
  ) {
    super()
  }

  async execute() {
    const { importJobId, taskId } = this.payload
    if (taskId) await this.tasks.markRunning(taskId)
    await this.runner.run(importJobId, taskId)
  }

  async failed(error: Error) {
    const { importJobId, taskId } = this.payload
    logger.error({ err: error, importJobId, taskId }, 'import failed')
    await this.runner.fail(importJobId, error.message)
    if (taskId) await this.tasks.fail(taskId, error.message)
  }
}
