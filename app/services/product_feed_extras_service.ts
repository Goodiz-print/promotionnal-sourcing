import ProductFeedExtra from '#models/product_feed_extra'
import { feedExtrasHash } from '#shared/helpers/feed_extras'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { ProductFeedExtrasWrite } from '#shared/types/supplier_feed'

/**
 * Archive des champs de flux sans colonne (`product_feed_extras`), écrite dans
 * la transaction de la fiche par `SupplierCatalogueImporter`. La ligne n'est
 * réécrite que si l'empreinte (`content_hash`) change : un import identique ne
 * touche ni le contenu ni `updated_at`. Jamais de prix (filtrés en amont par
 * le connecteur), jamais exposée au front.
 */
export default class ProductFeedExtrasService {
  /** Écrit les extras d'une fiche ; `true` s'ils ont été créés ou réécrits. */
  async sync(trx: TransactionClientContract, write: ProductFeedExtrasWrite): Promise<boolean> {
    const contentHash = feedExtrasHash(write.extras)
    const stored = await ProductFeedExtra.query({ client: trx })
      .where('productId', write.productId)
      .select('id', 'productId', 'contentHash')
      .first()
    if (stored?.contentHash === contentHash) return false
    const columns = { supplierId: write.supplierId, ...write.extras, contentHash }
    if (stored) {
      await stored.useTransaction(trx).merge(columns).save()
      return true
    }
    await ProductFeedExtra.create({ productId: write.productId, ...columns }, { client: trx })
    return true
  }
}
