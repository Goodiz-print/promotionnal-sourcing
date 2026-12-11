import { BaseSchema } from '@adonisjs/lucid/schema'

const MANAGED_BY_CHECK = 'category_attributes_managed_by_check'

/**
 * Lien catégorie ↔ attribut : `is_default_visible` (faux = le filtre est rangé
 * sous « plus de filtres ») et `managed_by` (voir `…070`). Défauts en base : les
 * liens existants restent visibles et à la main de l'admin.
 */
export default class extends BaseSchema {
  protected tableName = 'category_attributes'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('is_default_visible').notNullable().defaultTo(true)
      table.string('managed_by', 10).notNullable().defaultTo('admin')
    })
    this.schema.raw(
      `ALTER TABLE ${this.tableName} ADD CONSTRAINT ${MANAGED_BY_CHECK} CHECK (managed_by IN ('admin', 'spec'))`
    )
  }

  async down() {
    this.schema.raw(`ALTER TABLE ${this.tableName} DROP CONSTRAINT IF EXISTS ${MANAGED_BY_CHECK}`)
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumns('is_default_visible', 'managed_by')
    })
  }
}
