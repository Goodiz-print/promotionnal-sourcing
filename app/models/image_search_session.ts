import { column } from '@adonisjs/lucid/orm'
import { ImageSearchSessionSchema } from '#database/schema'
import type { ImageDeducedFilters } from '#shared/types/image_search'

/**
 * Session de recherche par image : vecteur de la photo (jamais la photo) et
 * filtres déduits, valables une heure pour l'utilisateur qui l'a envoyée.
 */
export default class ImageSearchSession extends ImageSearchSessionSchema {
  static table = 'image_search_sessions'

  /** L'identifiant est un UUID généré par l'application, pas une séquence. */
  static selfAssignPrimaryKey = true

  /** `NULL` : similarité éteinte, la photo est cherchée par les mots-clés de sa description. */
  declare embedding: number[] | null

  // `jsonb` : sérialisé à l'écriture (le pilote `pg` prendrait un tableau pour un tableau SQL).
  @column({ prepare: (value: ImageDeducedFilters) => JSON.stringify(value) })
  declare filters: ImageDeducedFilters
}
