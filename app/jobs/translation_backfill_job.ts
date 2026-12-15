import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUES } from '#shared/types/queue'
import logger from '@adonisjs/core/services/logger'
import app from '@adonisjs/core/services/app'
import type { TranslatableEntity } from '#shared/types/ai'

interface TranslationBackfillPayload {
  /** Types à rattraper ; tous si absent. */
  entities?: TranslatableEntity[]
  /** Produits d'une seule fiche fournisseur (rattachement, #240). */
  supplierId?: number
  /** Tâche de fond du bandeau admin (absente pour le rattachement automatique). */
  taskId?: number
}

/**
 * Rattrapage des traductions lancé depuis le back-office (#177), ou au
 * rattachement d'une fiche fournisseur pour ses seuls produits (#240) : met en file un
 * `TranslateEntityJob` par entité à traduire, comme `node ace translation:backfill`.
 * Idempotent (clé de traduction) : pas de nouvel essai automatique, l'admin relance.
 *
 * `TranslationBackfillService` importe le modèle `Product` : un job est chargé au
 * boot de la queue, avant le service `hash` (voir la règle DI de `CLAUDE.md`). Le
 * service est donc importé et résolu dans `execute()` uniquement.
 */
export default class TranslationBackfillJob extends Job<TranslationBackfillPayload> {
  static options: JobOptions = {
    queue: QUEUES.bulk,
    // Pas de timeout : parcourt tout le catalogue, durée non bornée.
    timeout: 0,
    maxRetries: 0,
  }

  async execute() {
    const { default: TranslationBackfillService } =
      await import('#services/translation_backfill_service')
    const backfill = await app.container.make(TranslationBackfillService)

    const { entities, supplierId, taskId } = this.payload
    // `supplierId` absent (rattrapage global) : l'option n'est pas transmise du tout.
    // Idem pour `taskId` (absent du rattachement automatique).
    const scope = {
      ...(supplierId !== undefined && { supplierId }),
      ...(taskId !== undefined && { taskId }),
    }
    const report = await backfill.backfill({ entities, ...scope })
    logger.info(
      { queued: report.queued, failed: report.failed, supplierId, taskId },
      'translation backfill'
    )
  }

  async failed(error: Error) {
    const { taskId } = this.payload
    logger.error({ err: error, taskId }, 'translation backfill failed')
    if (taskId) {
      const { default: BackgroundTaskService } = await import('#services/background_task_service')
      const tasks = await app.container.make(BackgroundTaskService)
      await tasks.fail(taskId, error.message)
    }
  }
}
