import { randomUUID } from 'node:crypto'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import ImageSearchSession from '#models/image_search_session'
import { parseImageFilters } from '#shared/helpers/image_search'
import {
  IMAGE_SEARCH_SESSION_TTL_MINUTES,
  type ImageDeducedFilters,
} from '#shared/types/image_search'

/** Ce qu'une session garde d'une photo : son vecteur (jamais la photo) et les filtres déduits. */
export interface ImageSearchSessionInput {
  userId: number
  /** `null` : similarité éteinte ou en échec, la photo est cherchée par mots-clés. */
  embedding: number[] | null
  model: string | null
  filters: ImageDeducedFilters
}

/**
 * Sessions de recherche par image (`image_search_sessions`) : création, lecture
 * par l'utilisateur qui l'a créée, purge des sessions échues.
 */
export default class ImageSearchSessionStore {
  create(input: ImageSearchSessionInput, now: DateTime = DateTime.now()) {
    return ImageSearchSession.create({
      id: randomUUID(),
      userId: input.userId,
      embedding: input.embedding,
      model: input.model,
      filters: input.filters,
      expiresAt: now.plus({ minutes: IMAGE_SEARCH_SESSION_TTL_MINUTES }),
    })
  }

  /**
   * Session `id` si elle appartient à `userId` et n'est pas échue, sinon `null` :
   * un jeton copié dans un lien ne donne rien à un autre compte.
   */
  async find(
    id: string,
    userId: number,
    now: DateTime = DateTime.now()
  ): Promise<ImageSearchSession | null> {
    const session = await ImageSearchSession.query()
      .where('id', id)
      .where('userId', userId)
      .where('expiresAt', '>', now.toSQL()!)
      .first()
    if (session) session.filters = parseImageFilters(session.filters)
    return session
  }

  /** Supprime les sessions échues ; retourne le nombre de lignes supprimées. */
  async purge(now: DateTime = DateTime.now()): Promise<number> {
    const deleted = await db
      .from(ImageSearchSession.table)
      .where('expires_at', '<=', now.toSQL()!)
      .delete()
    return Number(deleted)
  }
}
