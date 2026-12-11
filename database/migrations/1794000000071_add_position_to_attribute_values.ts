import { BaseSchema } from '@adonisjs/lucid/schema'

const MANAGED_BY_CHECK = 'attribute_values_managed_by_check'

/**
 * Ordre d'affichage d'une valeur dans son attribut (`position`, ordre du
 * référentiel : « XS » avant « S ») et origine de la ligne (`managed_by`, voir
 * `…070`). Défauts en base : les valeurs existantes restent à `0` / `admin`,
 * leur ordre retombe sur l'identifiant tant que le référentiel n'est pas chargé.
 */
export default class extends BaseSchema {
  protected tableName = 'attribute_values'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.integer('position').notNullable().defaultTo(0)
      table.string('managed_by', 10).notNullable().defaultTo('admin')
    })
    this.schema.raw(
      `ALTER TABLE ${this.tableName} ADD CONSTRAINT ${MANAGED_BY_CHECK} CHECK (managed_by IN ('admin', 'spec'))`
    )
  }

  async down() {
    this.schema.raw(`ALTER TABLE ${this.tableName} DROP CONSTRAINT IF EXISTS ${MANAGED_BY_CHECK}`)
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumns('position', 'managed_by')
    })
  }
}
