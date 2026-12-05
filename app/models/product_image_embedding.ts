import { belongsTo } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import { ProductImageEmbeddingSchema } from '#database/schema'
import ProductImage from '#models/product_image'

/**
 * Vecteur d'une image du catalogue (lot 3 de la recherche, ADR 0007), calculé
 * par `ImageEmbeddingService` et fourni à l'index (embedder `image`).
 */
export default class ProductImageEmbedding extends ProductImageEmbeddingSchema {
  static table = 'product_image_embeddings'

  declare embedding: number[]

  @belongsTo(() => ProductImage)
  declare productImage: BelongsTo<typeof ProductImage>
}
