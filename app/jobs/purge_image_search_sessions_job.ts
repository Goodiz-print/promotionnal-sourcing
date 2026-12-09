import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUES } from '#shared/types/queue'
import logger from '@adonisjs/core/services/logger'
import app from '@adonisjs/core/services/app'

/**
 * Purge planifiée des sessions de recherche par image échues (vecteur de la
 * photo et filtres déduits, gardés une heure) : cf.
 * `ImageSearchSessionStore#purge` et `start/scheduler.ts`.
 *
 * ⚠️ Exception à la règle « imports en haut du fichier » : le store importe un
 * **modèle Lucid**, et la queue charge les modules de job **au boot** — il est
 * donc importé et résolu dans `execute()`. Voir la règle DI de `CLAUDE.md`.
 */
export default class PurgeImageSearchSessionsJob extends Job {
  static options: JobOptions = {
    queue: QUEUES.default,
    maxRetries: 3,
  }

  async execute() {
    const { default: ImageSearchSessionStore } =
      await import('#services/image_search_session_store')
    const sessions = await app.container.make(ImageSearchSessionStore)

    const deleted = await sessions.purge()
    if (deleted > 0) logger.info({ deleted }, 'image search sessions purged')
  }

  async failed(error: Error) {
    logger.error({ err: error }, 'purge image search sessions failed')
  }
}
