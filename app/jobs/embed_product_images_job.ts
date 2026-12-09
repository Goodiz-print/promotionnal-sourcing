import { Job } from '@adonisjs/queue'
import type { JobOptions } from '@adonisjs/queue/types'
import { QUEUES } from '#shared/types/queue'
import logger from '@adonisjs/core/services/logger'
import app from '@adonisjs/core/services/app'
import { ImageEmbeddingFailedError } from '#exceptions/image_search_errors'

interface EmbedProductImagesPayload {
  productId: number
}

/**
 * Vectorise les images indexables d'un produit (rôles `primary` et `view`) pour
 * la similarité visuelle (lot 3, ADR 0007), puis réindexe le produit si ses
 * vecteurs ont changé. Dispatché par `SearchSyncService` sur `ProductChanged`.
 *
 * **Idempotent** : l'état voulu est recalculé depuis PostgreSQL ; un vecteur
 * n'est recalculé que si l'empreinte du fichier ou le modèle a changé — un
 * doublon ou un rejeu ne rappelle pas le fournisseur d'embeddings.
 *
 * ⚠️ Exception à la règle « imports en haut du fichier » : les deux services
 * importent des **modèles Lucid**, et la queue charge les modules de job **au
 * boot** (`loadJobs`) — évaluer un modèle à ce stade casse le service `hash`.
 * Ils sont donc importés et résolus dans `execute()`, comme `IndexProductJob`.
 * Voir la règle DI de `CLAUDE.md`.
 */
export default class EmbedProductImagesJob extends Job<EmbedProductImagesPayload> {
  static options: JobOptions = {
    queue: QUEUES.bulk,
    // Timeout : fournisseur d'embeddings d'image + Meilisearch.
    timeout: '5m',
    maxRetries: 5,
  }

  async execute() {
    const { default: ImageEmbeddingService } = await import('#services/image_embedding_service')
    const { default: ProductIndexService } = await import('#services/product_index_service')
    const embeddings = await app.container.make(ImageEmbeddingService)
    if (!embeddings.enabled) return

    const { productId } = this.payload
    const result = await embeddings.syncProduct(productId)
    const changed = result.embedded + result.removed > 0
    const index = await app.container.make(ProductIndexService)
    if (changed && index.enabled) await index.sync([productId])
    logger.info({ productId, ...result }, 'product images embedded')
    // Échec peut-être passager (fournisseur limité en débit) : le job est rejoué.
    // Les images déjà vectorisées ne sont pas recalculées.
    if (result.failed > 0) throw new ImageEmbeddingFailedError(`${result.failed} image(s) failed`)
  }

  async failed(error: Error) {
    logger.error(
      { err: error, productId: this.payload.productId },
      'product image embedding failed'
    )
  }
}
