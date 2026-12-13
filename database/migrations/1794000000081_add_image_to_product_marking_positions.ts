import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Photo d'une zone de marquage (lot 4c) : copie Cellar de la photo du flux
 * fournisseur (zone dessinée de préférence) et URL d'origine. L'URL sert à ne pas
 * retélécharger une photo déjà copiée, quelle que soit la fiche. `SET NULL` si
 * l'objet disparaît : la zone reste, sans photo.
 */
export default class extends BaseSchema {
  protected tableName = 'product_marking_positions'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table
        .integer('image_storage_object_id')
        .unsigned()
        .nullable()
        .references('id')
        .inTable('storage_objects')
        .onDelete('SET NULL')
      table.string('image_source_url', 2048).nullable()
      table.index(['image_source_url'])
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex(['image_source_url'])
      table.dropColumn('image_source_url')
      table.dropForeign(['image_storage_object_id'])
      table.dropColumn('image_storage_object_id')
    })
  }
}
