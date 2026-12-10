import { inject } from '@adonisjs/core'
import ReferenceDataService from '#services/reference_data_service'
import SearchSyncService from '#services/search_sync_service'
import type OrganizationCatalogueChanged from '#events/organization_catalogue_changed'

/**
 * Met en queue la synchronisation de l'index de recherche pour tout le catalogue
 * de l'organisation (no-op sans `MEILISEARCH_HOST`).
 *
 * Une organisation archivée, rejetée ou réhabilitée (modération) change les
 * catégories qui ont un produit visible : la liste calculée des catégories
 * disponibles est oubliée (cache des données de référence, #338).
 */
@inject()
export default class OnOrganizationCatalogueChanged {
  constructor(
    private sync: SearchSyncService,
    private referenceData: ReferenceDataService
  ) {}

  async handle({ organizationId }: OrganizationCatalogueChanged) {
    this.referenceData.invalidate('availableCategories')
    await this.sync.queueOrganization(organizationId)
  }
}
