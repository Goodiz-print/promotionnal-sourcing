import { inject } from '@adonisjs/core'
import SearchSyncService from '#services/search_sync_service'
import type ProductChanged from '#events/product_changed'

/**
 * Met en queue la synchronisation de l'index de recherche du produit (no-op sans
 * `MEILISEARCH_HOST`) et la vectorisation de ses images (no-op sans
 * `IMAGE_EMBEDDING_ENABLED`) : cette dernière réindexe le produit si ses vecteurs
 * ont changé.
 */
@inject()
export default class OnProductChanged {
  constructor(private sync: SearchSyncService) {}

  async handle({ productId }: ProductChanged) {
    await this.sync.queueProduct(productId)
    await this.sync.queueImageEmbeddings(productId)
  }
}
