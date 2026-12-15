import { belongsTo, hasMany, scope } from '@adonisjs/lucid/orm'
import type { ModelQueryBuilderContract } from '@adonisjs/lucid/types/model'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import { ProductMarkingPositionSchema } from '#database/schema'
import Product from '#models/product'
import ProductDocument from '#models/product_document'
import ProductMarkingPositionTechnique from '#models/product_marking_position_technique'
import StorageObject from '#models/storage_object'

/**
 * Zone de marquage d'un produit (écart 2), 1..N par produit. Le gabarit pointe
 * un document du produit de type `marking_template` (`SET NULL` si le document
 * est supprimé). La photo de la zone (lot 4c) est une copie Cellar
 * (`image_storage_object_id`, référence de `STORAGE_REFERENCES`).
 */
export default class ProductMarkingPosition extends ProductMarkingPositionSchema {
  static table = 'product_marking_positions'

  /**
   * Zones telles qu'affichées sur la fiche : dans l'ordre, techniques ordonnées,
   * photo et gabarit (lot 4c) préchargés.
   */
  static forProductPage = scope(
    (query: ModelQueryBuilderContract<typeof ProductMarkingPosition>) => {
      query
        .orderBy('position')
        .preload('techniques', (rows) => rows.orderBy('id'))
        .preload('image')
        .preload('templateDocument', (template) => template.preload('storageObject'))
    }
  )

  @belongsTo(() => Product)
  declare product: BelongsTo<typeof Product>

  @belongsTo(() => ProductDocument, { foreignKey: 'templateDocumentId' })
  declare templateDocument: BelongsTo<typeof ProductDocument>

  @belongsTo(() => StorageObject, { foreignKey: 'imageStorageObjectId' })
  declare image: BelongsTo<typeof StorageObject>

  @hasMany(() => ProductMarkingPositionTechnique, { foreignKey: 'markingPositionId' })
  declare techniques: HasMany<typeof ProductMarkingPositionTechnique>
}
