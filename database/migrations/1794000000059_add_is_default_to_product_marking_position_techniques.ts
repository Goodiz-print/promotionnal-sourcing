import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Technique proposée par défaut sur une position de marquage (indicateur
 * `default` des flux fournisseurs). `false` pour les lignes existantes et pour
 * les techniques saisies au formulaire.
 */
export default class extends BaseSchema {
  protected tableName = 'product_marking_position_techniques'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('is_default').notNullable().defaultTo(false)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('is_default')
    })
  }
}
