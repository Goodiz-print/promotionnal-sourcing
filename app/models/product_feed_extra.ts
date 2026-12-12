import { column } from '@adonisjs/lucid/orm'
import { ProductFeedExtraSchema } from '#database/schema'
import type { FeedNode } from '#shared/types/supplier_feed'

/**
 * Champs d'un flux fournisseur sans colonne, une ligne par fiche
 * (`product_feed_extras`). Écrite par l'import seulement
 * (`ProductFeedExtrasService`) : aucune relation sur `Product`, aucun
 * transformer, rien d'exposé au front ni d'indexé.
 */
export default class ProductFeedExtra extends ProductFeedExtraSchema {
  static table = 'product_feed_extras'

  // `pg` sérialiserait mal un objet vide ou un tableau : document JSON explicite.
  @column({ prepare: (value: FeedNode) => JSON.stringify(value) })
  declare product: FeedNode

  @column({ prepare: (value: Record<string, FeedNode>) => JSON.stringify(value) })
  declare variants: Record<string, FeedNode>

  @column({ prepare: (value: Record<string, FeedNode>) => JSON.stringify(value) })
  declare positions: Record<string, FeedNode>
}
