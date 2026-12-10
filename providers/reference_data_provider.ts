import type { ApplicationService } from '@adonisjs/core/types'
import ReferenceDataCache from '#services/reference_data/reference_data_cache'
import DatabaseReferenceDataVersionStore from '#services/reference_data/reference_data_version_store'
import { REFERENCE_DATA_CACHE_TTL_MS } from '#shared/types/reference_data'

/**
 * Cache des données de référence du catalogue (#338) : un seul par process
 * (web ou worker). Une invalidation est propagée aux autres par les compteurs
 * de version en base ; la durée de vie (`REFERENCE_DATA_CACHE_TTL_MS`) est le
 * filet de sécurité.
 */
export default class ReferenceDataProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton(
      ReferenceDataCache,
      () =>
        new ReferenceDataCache({
          ttlMs: REFERENCE_DATA_CACHE_TTL_MS,
          store: new DatabaseReferenceDataVersionStore(),
        })
    )
  }
}
