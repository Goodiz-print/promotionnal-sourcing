import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Dernier état connu de chaque flux d'un fournisseur (une ligne par
 * fournisseur et par flux, mise à jour à chaque import) : date de
 * téléchargement, date et validité annoncées par le flux, devise, nombre
 * d'enregistrements et, dans `payload`, les données globales du flux qui ne
 * s'attachent à aucune fiche (grille complète de marquage, libellés des
 * techniques). Ces données portent des prix nets : elles restent en base,
 * jamais transformées vers le front ni indexées.
 */
export default class extends BaseSchema {
  protected tableName = 'supplier_feed_snapshots'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('supplier_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('suppliers')
        .onDelete('CASCADE')
      table.string('feed', 100).notNullable()
      table.timestamp('fetched_at').notNullable()
      table.date('source_date').nullable()
      table.date('valid_from').nullable()
      table.date('valid_until').nullable()
      table.string('currency', 3).nullable()
      table.integer('record_count').nullable()
      table.jsonb('payload').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()

      table.unique(['supplier_id', 'feed'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
