import { inject } from '@adonisjs/core'
import { Job, exponentialBackoff } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUES } from '#shared/types/queue'
import logger from '@adonisjs/core/services/logger'
import BackgroundTaskService from '#services/background_task_service'
import AnnouncementDispatcher from '#services/announcement_dispatcher'
import type { SendAnnouncementPayload } from '#shared/types/announcement'

/**
 * Distribue une annonce plateforme (#169) hors de la requête admin : un segment
 * peut compter des milliers d'utilisateurs. La distribution est rejouable (voir
 * `AnnouncementDispatcher`), donc un échec transitoire est retenté avec backoff.
 * Pas d'import de modèle Lucid : les jobs sont chargés au boot de la queue.
 */
@inject()
export default class SendAnnouncementJob extends Job<SendAnnouncementPayload> {
  static options: JobOptions = {
    queue: QUEUES.critical,
    // Timeout : met en file un mail par destinataire (milliers).
    timeout: '30m',
    retry: {
      maxRetries: 3,
      backoff: exponentialBackoff({ baseDelay: '30s', maxDelay: '10m' }),
    },
    removeOnFail: { age: '30d' },
  }

  constructor(
    private dispatcher: AnnouncementDispatcher,
    private tasks: BackgroundTaskService
  ) {
    super()
  }

  async execute() {
    const { announcementId, taskId } = this.payload
    if (taskId) await this.tasks.markRunning(taskId)
    const recipients = await this.dispatcher.deliver(announcementId)
    // Distribuée, ou déjà envoyée par un essai précédent : la tâche est close.
    if (taskId) await this.tasks.succeed(taskId)
    logger.info({ announcementId, recipients, taskId }, 'announcement sent')
  }

  async failed(error: Error) {
    const { announcementId, taskId } = this.payload
    logger.error({ err: error, announcementId, taskId }, 'announcement failed')
    await this.dispatcher.markFailed(announcementId, error)
    if (taskId) await this.tasks.fail(taskId, error.message)
  }
}
