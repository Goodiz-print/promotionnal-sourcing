import { inject } from '@adonisjs/core'
import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUES } from '#shared/types/queue'
import logger from '@adonisjs/core/services/logger'
import aiConfig from '#config/ai'
import { TranslationRefusedError } from '#exceptions/ai_errors'
import { llmApiKey } from '#shared/helpers/llm'
import BackgroundTaskService from '#services/background_task_service'
import TranslationService from '#services/translation_service'
import ReferenceDataCache from '#services/reference_data/reference_data_cache'
import { referenceKindsOf } from '#shared/helpers/reference_data'
import type { TranslatableEntity } from '#shared/types/ai'

interface TranslateEntityPayload {
  entity: TranslatableEntity
  entityId: number
  sourceLocale: string
  targetLocales: string[]
  /** Tâche de fond du bandeau admin (absente pour le rattachement automatique). */
  taskId?: number
}

/**
 * Traduit une entité (produit, catégorie, attribut, valeur d'attribut) de sa
 * locale source vers `targetLocales`, en un seul appel IA (#75). **Rejouable
 * sans surcoût** : `TranslationService` saute l'appel si les clés d'idempotence
 * sont inchangées (retry, crash, redéploiement). No-op tant que
 * `ai.translation.enabled` est faux ou que la clé du fournisseur actif
 * (Claude, sinon Mistral) manque : la traduction est alors indisponible, sans échec
 * ni réessai. Un refus du modèle n'est pas rejoué non plus (même réponse, refacturée).
 *
 * Les traductions écrites rendent caduc le cache des données de référence
 * (#338) de ce process (`ReferenceDataCache` n'importe aucun modèle).
 *
 * Pas d'import de modèle Lucid (les jobs sont chargés au boot) : le service
 * passe par `db`. Voir la règle DI de `CLAUDE.md`.
 */
@inject()
export default class TranslateEntityJob extends Job<TranslateEntityPayload> {
  static options: JobOptions = {
    queue: QUEUES.bulk,
    // Timeout : un appel LLM pour toutes les langues cibles.
    timeout: '5m',
    maxRetries: 3,
  }

  constructor(
    private translations: TranslationService,
    private referenceCache: ReferenceDataCache,
    private tasks: BackgroundTaskService
  ) {
    super()
  }

  async execute() {
    const { entity, entityId, sourceLocale, targetLocales, taskId } = this.payload

    // IA désactivée ou clé absente : no-op comptant comme traité.
    if (!aiConfig.translation.enabled) {
      if (taskId) await this.tasks.incrementProcessed(taskId)
      return
    }
    if (!llmApiKey(aiConfig)) {
      logger.warn(
        { provider: aiConfig.provider, entity, entityId },
        'translation skipped: no API key for the active AI provider'
      )
      if (taskId) await this.tasks.incrementProcessed(taskId)
      return
    }

    try {
      await this.translations.translate({ entity, entityId, sourceLocale, targetLocales })
      // Vide le cache de ce process et publie le changement : le web le voit via
      // les compteurs de version (`ReferenceDataCache`).
      this.referenceCache.invalidate(...referenceKindsOf(entity))
      if (taskId) await this.tasks.incrementProcessed(taskId)
    } catch (error) {
      if (!(error instanceof TranslationRefusedError)) throw error
      // Refus du modèle non rejoué : compte comme échoué, pas comme traité.
      logger.warn({ entity, entityId }, 'translation refused by the model, not retried')
      if (taskId) await this.tasks.incrementProcessed(taskId, { failed: true })
    }
  }

  async failed(error: Error) {
    const { entity, entityId, taskId } = this.payload
    logger.error({ err: error, entity, entityId, taskId }, 'translate entity failed')
    // Échec définitif après les retries : compte comme élément échoué.
    if (taskId) await this.tasks.incrementProcessed(taskId, { failed: true })
  }
}
