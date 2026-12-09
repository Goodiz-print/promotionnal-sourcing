import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUES } from '#shared/types/queue'
import logger from '@adonisjs/core/services/logger'
import app from '@adonisjs/core/services/app'

/**
 * Alerte hebdomadaire des produits publiés sans image ou sans texte fr/en :
 * cf. `ProductQualityAlertService#notifyAll` et `start/scheduler.ts`. Aucune
 * reprise : la passe suivante recalcule tout.
 *
 * ⚠️ Exception à la règle « imports en haut du fichier » : le service importe
 * des modèles Lucid ; il est importé et résolu dans `execute()` (la queue
 * charge les jobs au boot, avant que les modèles soient sûrs).
 */
export default class NotifyProductQualityJob extends Job {
  static options: JobOptions = {
    queue: QUEUES.default,
    maxRetries: 0,
  }

  async execute() {
    const { default: ProductQualityAlertService } =
      await import('#services/product_quality_alert_service')
    const alerts = await app.container.make(ProductQualityAlertService)
    const result = await alerts.notifyAll()
    logger.info({ ...result }, 'product quality alerts sent')
  }

  async failed(error: Error) {
    logger.error({ err: error }, 'product quality alerts failed')
  }
}
