import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'
import searchConfig from '#config/search'
import ProductImage from '#models/product_image'
import ProductImageEmbedding from '#models/product_image_embedding'
import StorageObject from '#models/storage_object'
import ImageEmbeddingProvider from '#services/image_embedding/image_embedding_provider'
import ImageNormalizer from '#services/image_normalizer'
import StorageService from '#services/storage/storage_service'
import { ImageEmbeddingFailedError } from '#exceptions/image_search_errors'
import { sequentially } from '#shared/helpers/async'
import { isVector } from '#shared/helpers/vectors'
import {
  NO_EMBEDDING_SYNC,
  addSyncResults,
  groupVectorsByProduct,
} from '#shared/helpers/image_embedding'
import {
  IMAGE_EMBEDDING_ROLES,
  type EmbeddingBatchHandler,
  type ImageEmbeddingSyncResult,
} from '#shared/types/image_search'

/** Nombre de produits traités par lot du rattrapage. */
const BACKFILL_BATCH_SIZE = 100

/**
 * Vecteurs des images du catalogue (lot 3, ADR 0007). Seules les images de rôle
 * `primary` ou `view` stockées sur Cellar sont vectorisées — la photo du produit
 * seul, pas les mises en scène ni les marquages.
 *
 * **Idempotent** : l'état voulu est recalculé depuis la base à chaque passage.
 * Un vecteur n'est recalculé que si l'empreinte du fichier
 * (`storage_objects.checksum`) ou le modèle a changé ; ceux des images retirées,
 * ou qui ont changé de rôle, sont supprimés. Une image qui échoue (fichier
 * illisible, fournisseur en erreur) est comptée dans `failed` et retentée au
 * passage suivant, sans bloquer les autres.
 */
@inject()
export default class ImageEmbeddingService {
  constructor(
    private provider: ImageEmbeddingProvider,
    private storage: StorageService,
    private normalizer: ImageNormalizer
  ) {}

  get enabled(): boolean {
    return searchConfig.imageEmbedder.enabled
  }

  /** Aligne les vecteurs des images d'un produit. No-op si la similarité est éteinte. */
  async syncProduct(productId: number): Promise<ImageEmbeddingSyncResult> {
    if (!this.enabled) return NO_EMBEDDING_SYNC

    const images = await ProductImage.query().where('productId', productId)
    const eligible = await this.eligible(images)
    const existing = await ProductImageEmbedding.query().whereIn(
      'productImageId',
      images.map((image) => image.id)
    )
    const stale = existing.filter((row) => !eligible.has(row.productImageId))
    const current = new Map(existing.map((row) => [row.productImageId, row]))
    const outdated = [...eligible].filter(([imageId, object]) =>
      this.isOutdated(current.get(imageId), object)
    )

    // Une image illisible ou refusée par le fournisseur ne bloque ni les autres
    // images, ni le retrait des vecteurs périmés : elle est comptée en échec.
    const done = await sequentially(outdated, ([imageId, object]) => this.tryEmbed(imageId, object))
    await Promise.all(stale.map((row) => row.delete()))
    const embedded = done.filter(Boolean).length
    return {
      embedded,
      removed: stale.length,
      unchanged: eligible.size - outdated.length,
      failed: outdated.length - embedded,
    }
  }

  /**
   * Vecteurs à fournir à l'index pour ces produits (plusieurs par produit : un
   * par image). Seuls ceux du modèle courant et d'une image encore indexable.
   */
  async vectorsFor(productIds: number[]): Promise<Map<number, number[][]>> {
    if (!this.enabled || productIds.length === 0) return new Map()

    const rows = await db
      .from('product_image_embeddings')
      .join('product_images', 'product_images.id', 'product_image_embeddings.product_image_id')
      .whereIn('product_images.product_id', productIds)
      .whereIn('product_images.role', [...IMAGE_EMBEDDING_ROLES])
      .where('product_image_embeddings.model', this.provider.model)
      .orderBy('product_images.position')
      .select('product_images.product_id as productId', 'product_image_embeddings.embedding')
    return groupVectorsByProduct(rows)
  }

  /**
   * Rattrapage (`search:embed-images`) : identifiants des produits qui portent au
   * moins une image indexable, après `afterId`, par lots.
   */
  async productIdsAfter(afterId: number, limit: number): Promise<number[]> {
    const rows = await db
      .from('product_images')
      .whereIn('role', [...IMAGE_EMBEDDING_ROLES])
      .whereNotNull('storage_object_id')
      .where('product_id', '>', afterId)
      .groupBy('product_id')
      .orderBy('product_id')
      .limit(limit)
      .select('product_id as id')
    return rows.map((row: { id: number }) => row.id)
  }

  /**
   * Rattrapage complet : vectorise, par lots de produits, toutes les images
   * indexables. `onBatch` reçoit les produits dont les vecteurs ont changé (à
   * réindexer) et l'avancement. Renvoie le bilan cumulé.
   */
  backfill(onBatch?: EmbeddingBatchHandler): Promise<ImageEmbeddingSyncResult> {
    return this.backfillFrom(0, NO_EMBEDDING_SYNC, onBatch)
  }

  /** Un lot après `afterId`, puis le suivant (récursif : la profondeur est le nombre de lots). */
  private async backfillFrom(
    afterId: number,
    total: ImageEmbeddingSyncResult,
    onBatch?: EmbeddingBatchHandler
  ): Promise<ImageEmbeddingSyncResult> {
    const ids = this.enabled ? await this.productIdsAfter(afterId, BACKFILL_BATCH_SIZE) : []
    if (ids.length === 0) return total

    const results = await sequentially(ids, (id) => this.syncProduct(id))
    const changed = ids.filter((_, index) => results[index].embedded + results[index].removed > 0)
    const next = results.reduce(addSyncResults, total)
    await onBatch?.(changed, next)
    return this.backfillFrom(ids[ids.length - 1], next, onBatch)
  }

  /** Images indexables (rôle et fichier prêt sur Cellar), avec leur objet stocké. */
  private async eligible(images: ProductImage[]): Promise<Map<number, StorageObject>> {
    const indexable = images.filter(
      (image) =>
        image.storageObjectId !== null &&
        (IMAGE_EMBEDDING_ROLES as readonly string[]).includes(image.role ?? '')
    )
    const objects = await StorageObject.query()
      .whereIn(
        'id',
        indexable.map((image) => image.storageObjectId!)
      )
      .where('status', 'ready')
    const byId = new Map(objects.map((object) => [object.id, object]))
    return new Map(
      indexable.flatMap((image) => {
        const object = byId.get(image.storageObjectId!)
        return object ? [[image.id, object] as const] : []
      })
    )
  }

  private isOutdated(row: ProductImageEmbedding | undefined, object: StorageObject): boolean {
    return !row || row.checksum !== object.checksum || row.model !== this.provider.model
  }

  /** `true` si l'image a été vectorisée ; un échec est loggé, jamais propagé. */
  private async tryEmbed(productImageId: number, object: StorageObject): Promise<boolean> {
    try {
      await this.embed(productImageId, object)
      return true
    } catch (error) {
      logger.warn({ err: error, productImageId }, 'product image could not be embedded')
      return false
    }
  }

  /** Vectorise le fichier et enregistre (ou remplace) le vecteur de l'image. */
  private async embed(productImageId: number, object: StorageObject): Promise<void> {
    const image = await this.normalizer.normalize(await this.storage.read(object))
    const embedding = await this.provider.embedImage(image)
    if (!isVector(embedding, this.provider.dimensions)) {
      throw new ImageEmbeddingFailedError('unexpected embedding dimension')
    }
    await ProductImageEmbedding.updateOrCreate(
      { productImageId },
      { model: this.provider.model, checksum: object.checksum, embedding }
    )
  }
}
