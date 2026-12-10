import app from '@adonisjs/core/services/app'
import ReferenceDataCache from '#services/reference_data/reference_data_cache'
import type { ReferenceDataKind } from '#shared/types/reference_data'

/**
 * Remplit les jeux `kinds` du cache des données de référence (#338) avec une
 * valeur témoin, pour vérifier ensuite qu'une écriture les oublie
 * (`cache.has(kind)` faux). Le cache est vidé avant chaque test par
 * `useDatabase` : la valeur témoin ne fuit pas d'un test à l'autre.
 */
export async function warmReferenceCache(
  kinds: readonly ReferenceDataKind[]
): Promise<ReferenceDataCache> {
  const cache = await app.container.make(ReferenceDataCache)
  await Promise.all(kinds.map((kind) => cache.remember(kind, async () => 'warm')))
  return cache
}
