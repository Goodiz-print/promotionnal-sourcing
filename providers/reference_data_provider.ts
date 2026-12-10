import type { ApplicationService } from '@adonisjs/core/types'
import ReferenceDataCache from '#services/reference_data/reference_data_cache'

/**
 * Cache des données de référence du catalogue (#338) : un seul par process
 * (web ou worker). L'invalidation est donc locale au process ; la durée de vie
 * (`REFERENCE_DATA_CACHE_TTL_MS`) borne l'incohérence entre instances.
 */
export default class ReferenceDataProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton(ReferenceDataCache, () => new ReferenceDataCache())
  }
}
