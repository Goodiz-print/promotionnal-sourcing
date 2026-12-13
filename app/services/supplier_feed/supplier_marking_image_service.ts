import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import ProductMarkingPosition from '#models/product_marking_position'
import StorageService from '#services/storage/storage_service'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import { sequentially } from '#shared/helpers/async'
import { markingImageUrls } from '#shared/helpers/feed_marking'
import { feedImageExtension } from '#shared/helpers/supplier_feed'
import type {
  FeedImageFile,
  NormalizedMarkingPosition,
  ResolvedMarkingImages,
} from '#shared/types/supplier_feed'

/**
 * Photos des zones de marquage des flux fournisseurs (lot 4c). Chaque URL est
 * copiée **une fois** dans Cellar puis réutilisée par toutes les zones qui
 * l'annoncent, quelle que soit la fiche. Jamais d'URL fournisseur servie.
 */
@inject()
export default class SupplierMarkingImageService {
  constructor(
    private http: SupplierHttpClient,
    private storage: StorageService
  ) {}

  /**
   * Copies Cellar des photos des zones, **hors transaction** (réseau lent). Une
   * photo injoignable ou qui n'est pas une image est écartée (warning) : la
   * zone garde sa photo connue. Une autre erreur libère les copies faites et
   * remonte.
   */
  async resolve(positions: NormalizedMarkingPosition[]): Promise<ResolvedMarkingImages> {
    const urls = markingImageUrls(positions)
    const byUrl = await this.copiedByUrl(urls)
    const fresh: number[] = []
    const copy = async (url: string): Promise<void> => {
      if (byUrl.has(url)) return
      const objectId = await this.download(url)
      if (objectId === null) return
      fresh.push(objectId)
      byUrl.set(url, objectId)
    }
    try {
      await sequentially(urls, copy)
      return { byUrl, freshStorageObjectIds: fresh }
    } catch (error) {
      await this.storage.discard(fresh)
      throw error
    }
  }

  /** Photos déjà copiées dans Cellar, toutes fiches confondues. */
  private async copiedByUrl(urls: string[]): Promise<Map<string, number>> {
    if (urls.length === 0) return new Map()
    const rows = await ProductMarkingPosition.query()
      .select('imageSourceUrl', 'imageStorageObjectId')
      .whereIn('imageSourceUrl', urls)
      .whereNotNull('imageStorageObjectId')
    return new Map(rows.map((row) => [row.imageSourceUrl ?? '', row.imageStorageObjectId ?? 0]))
  }

  /** Télécharge et stocke une photo ; `null` si elle est écartée. */
  private async download(url: string): Promise<number | null> {
    const image = await this.fetchImage(url)
    if (image === null) return null
    const object = await this.storage.storeContent(image.content, image.extension, image.mimeType)
    return object.id
  }

  /**
   * Contenu de la photo, ou `null` (warning) si elle est injoignable ou n'est
   * pas une image acceptée. Le prochain import réessaiera.
   */
  private async fetchImage(url: string): Promise<FeedImageFile | null> {
    try {
      const { content, mimeType } = await this.http.getBuffer(url)
      const extension = feedImageExtension(mimeType)
      if (extension !== null) return { content, extension, mimeType: mimeType.split(';')[0].trim() }
      logger.warn({ mimeType }, 'supplier marking image is not an image, skipped')
    } catch (error) {
      // Le message d'erreur du client HTTP porte déjà l'URL masquée.
      logger.warn({ err: error }, 'supplier marking image download failed, skipped')
    }
    return null
  }
}
