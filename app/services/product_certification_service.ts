import { inject } from '@adonisjs/core'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { feedCertificationChanges } from '#shared/helpers/certification'
import type { ProductCertificationLink } from '#shared/types/certification'
import type Product from '#models/product'

const PIVOT_TABLE = 'product_certifications'

/**
 * Labels de conformité d'un produit écrits par l'import de flux (lot 4a). Le
 * pivot porte l'origine de chaque ligne (`manual` ou `feed`) : l'import ne
 * retire que ses propres lignes, jamais une saisie du formulaire fournisseur.
 */
@inject()
export default class ProductCertificationService {
  /**
   * Aligne les lignes `feed` du produit sur les labels du flux : ajoute les
   * nouveaux, retire ceux qu'il n'annonce plus. Un label déjà saisi à la main
   * reste `manual`.
   */
  async syncFromFeed(
    trx: TransactionClientContract,
    product: Product,
    certificationIds: number[]
  ): Promise<void> {
    const current = await this.links(trx, product)
    const { attach, detach } = feedCertificationChanges(current, certificationIds)
    if (detach.length > 0) {
      await trx
        .from(PIVOT_TABLE)
        .where('product_id', product.id)
        .where('source', 'feed')
        .whereIn('certification_id', detach)
        .delete()
    }
    if (attach.length > 0) {
      await trx.table(PIVOT_TABLE).multiInsert(
        attach.map((certificationId) => ({
          product_id: product.id,
          certification_id: certificationId,
          source: 'feed',
        }))
      )
    }
  }

  /** Le produit porte-t-il un label éco, saisi ou importé ? */
  async hasEcoCertification(trx: TransactionClientContract, product: Product): Promise<boolean> {
    const row = await trx
      .from(PIVOT_TABLE)
      .join('certifications', 'certifications.id', `${PIVOT_TABLE}.certification_id`)
      .where(`${PIVOT_TABLE}.product_id`, product.id)
      .where('certifications.is_eco', true)
      .select(`${PIVOT_TABLE}.certification_id`)
      .first()
    return row !== null && row !== undefined
  }

  private async links(
    trx: TransactionClientContract,
    product: Product
  ): Promise<ProductCertificationLink[]> {
    const rows: { certification_id: number; source: ProductCertificationLink['source'] }[] =
      await trx
        .from(PIVOT_TABLE)
        .where('product_id', product.id)
        .select('certification_id', 'source')
    return rows.map((row) => ({ certificationId: row.certification_id, source: row.source }))
  }
}
