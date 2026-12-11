import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { ProductAttributeSchema } from '#database/schema'
import Product from '#models/product'
import Attribute from '#models/attribute'
import AttributeValue from '#models/attribute_value'
import type { ProductAttributeSource } from '#shared/types/attribute'

export default class ProductAttribute extends ProductAttributeSchema {
  static table = 'product_attributes'

  /**
   * Une ligne porte exactement une valeur (contrainte en base, ADR 0009) : une
   * valeur de liste (`attributeValueId`), un nombre, un texte ou un oui / non.
   */
  declare source: ProductAttributeSource

  @belongsTo(() => Product)
  declare product: BelongsTo<typeof Product>

  @belongsTo(() => Attribute)
  declare attribute: BelongsTo<typeof Attribute>

  @belongsTo(() => AttributeValue)
  declare attributeValue: BelongsTo<typeof AttributeValue>
}
