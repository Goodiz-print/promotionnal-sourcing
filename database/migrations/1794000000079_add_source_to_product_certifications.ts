import { BaseSchema } from '@adonisjs/lucid/schema'

const SOURCE_CHECK = 'product_certifications_source_check'

/**
 * Origine d'un label rattaché à un produit (lot 4a) : `manual` (formulaire
 * fournisseur, défaut des lignes existantes) ou `feed` (import de flux). Le
 * réimport ne retire que les lignes `feed` que le flux n'annonce plus : une
 * saisie manuelle n'est jamais touchée.
 */
export default class extends BaseSchema {
  protected tableName = 'product_certifications'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('source', 10).notNullable().defaultTo('manual')
    })
    this.schema.raw(
      `ALTER TABLE ${this.tableName} ADD CONSTRAINT ${SOURCE_CHECK} CHECK (source IN ('manual', 'feed'))`
    )
  }

  async down() {
    this.schema.raw(`ALTER TABLE ${this.tableName} DROP CONSTRAINT IF EXISTS ${SOURCE_CHECK}`)
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('source')
    })
  }
}
