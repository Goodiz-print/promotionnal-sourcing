import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Champs des flux fournisseur sans colonne, archivés tels quels (lot E, Midocean
 * d'abord) : une ligne par fiche, réécrite par l'import seulement quand
 * `content_hash` (sha256 de la sérialisation canonique) change. Jamais de prix,
 * jamais exposés au front ni indexés dans Meilisearch. Voir
 * `docs/supplier-feeds.md`.
 */
export default class extends BaseSchema {
  protected tableName = 'product_feed_extras'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table
        .integer('product_id')
        .unsigned()
        .notNullable()
        .unique()
        .references('id')
        .inTable('products')
        .onDelete('CASCADE')
      table
        .integer('supplier_id')
        .unsigned()
        .notNullable()
        .references('id')
        .inTable('suppliers')
        .onDelete('CASCADE')
      // Champs de la fiche ; déclinaisons par SKU ; positions par `position_id`.
      table.jsonb('product').notNullable().defaultTo('{}')
      table.jsonb('variants').notNullable().defaultTo('{}')
      table.jsonb('positions').notNullable().defaultTo('{}')
      table.specificType('content_hash', 'char(64)').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()

      table.index(['supplier_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
