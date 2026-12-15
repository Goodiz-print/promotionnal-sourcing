import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * URL d'origine d'un PDF importé d'un flux fournisseur (lot 4b). `NULL` = document
 * déposé à la main, que l'import ne touche jamais. Unique par fiche : une URL
 * n'y est rattachée qu'une fois. L'index sert aussi à retrouver une URL déjà
 * copiée dans Cellar, quelle que soit la fiche, pour ne pas la retélécharger.
 */
export default class extends BaseSchema {
  protected tableName = 'product_documents'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('source_url', 2048).nullable()
      table.unique(['product_id', 'source_url'])
      table.index(['source_url'])
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropIndex(['source_url'])
      table.dropUnique(['product_id', 'source_url'])
      table.dropColumn('source_url')
    })
  }
}
