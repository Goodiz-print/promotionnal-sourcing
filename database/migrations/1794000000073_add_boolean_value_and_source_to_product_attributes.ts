import { BaseSchema } from '@adonisjs/lucid/schema'
import { BACKFILL_FEED_SOURCE_SQL } from '#database/product_attribute_source'

const SOURCE_CHECK = 'product_attributes_source_check'

/**
 * Valeur oui / non d'un attribut sur un produit (`value_boolean`, une ligne
 * absente = inconnu) et origine de la ligne (`source`) : `manual` = saisie
 * (fournisseur, admin), `feed` = écrite par un import de flux.
 *
 * `source` est rétro-rempli à `feed` pour les produits venus d'un flux
 * (`products.external_id` renseigné). Les deux colonnes ont un défaut en base :
 * l'ancienne version de l'application, qui tourne encore pendant la bascule,
 * écrit ses lignes sans elles.
 */
export default class extends BaseSchema {
  protected tableName = 'product_attributes'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.boolean('value_boolean').nullable()
      table.string('source', 10).notNullable().defaultTo('manual')
    })
    this.schema.raw(
      `ALTER TABLE ${this.tableName} ADD CONSTRAINT ${SOURCE_CHECK} CHECK (source IN ('manual', 'feed'))`
    )
    this.schema.raw(BACKFILL_FEED_SOURCE_SQL)
  }

  async down() {
    this.schema.raw(`ALTER TABLE ${this.tableName} DROP CONSTRAINT IF EXISTS ${SOURCE_CHECK}`)
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumns('value_boolean', 'source')
    })
  }
}
