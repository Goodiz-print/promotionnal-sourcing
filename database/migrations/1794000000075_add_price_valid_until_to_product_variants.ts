import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Fin de validité du prix net d'une déclinaison, telle que l'annonce le flux
 * fournisseur (Midocean : `pricelist.valid_until`). `null` = inconnue ou sans
 * échéance. Écrasée à chaque import.
 */
export default class extends BaseSchema {
  protected tableName = 'product_variants'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.date('price_valid_until').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('price_valid_until')
    })
  }
}
