import { inject } from '@adonisjs/core'
import ReferenceDataService from '#services/reference_data_service'
import SearchSyncService from '#services/search_sync_service'
import type ProductChanged from '#events/product_changed'

/**
 * Met en queue la synchronisation de l'index de recherche du produit (no-op sans
 * `MEILISEARCH_HOST`) et la vectorisation de ses images (no-op sans
 * `IMAGE_EMBEDDING_ENABLED`) : cette dernière réindexe le produit si ses vecteurs
 * ont changé.
 *
 * Un produit activé, désactivé, rejeté ou réhabilité (modération) peut faire
 * entrer ou sortir sa catégorie du filtre : la liste calculée des catégories
 * disponibles est oubliée (cache des données de référence, #338).
 */
@inject()
export default class OnProductChanged {
  constructor(
    private sync: SearchSyncService,
    private referenceData: ReferenceDataService
  ) {}

  async handle({ productId }: ProductChanged) {
    this.referenceData.invalidate('availableCategories')
    await this.sync.queueProduct(productId)
    await this.sync.queueImageEmbeddings(productId)
  }
}
