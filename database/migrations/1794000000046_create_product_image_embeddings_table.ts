import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Vecteurs des images du catalogue (lot 3 de la recherche, ADR 0007) : un
 * vecteur par image de rôle `primary` ou `view`, calculé par l'application
 * (`EmbedProductImagesJob`) puis fourni à Meilisearch (embedder `image`,
 * `userProvided`). `checksum` est l'empreinte du fichier vectorisé
 * (`storage_objects.checksum`) : le vecteur n'est recalculé que si elle, ou le
 * modèle, change. PostgreSQL ne fait aucune recherche vectorielle dessus : un
 * simple `real[]` suffit, sans dimension figée par le schéma.
 */
export default class extends BaseSchema {
  protected tableName = 'product_image_embeddings'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table
        .integer('product_image_id')
        .unsigned()
        .notNullable()
        .unique()
        .references('id')
        .inTable('product_images')
        .onDelete('CASCADE')
      table.string('model', 100).notNullable()
      table.string('checksum', 64).notNullable()
      table.specificType('embedding', 'real[]').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
