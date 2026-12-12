import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Validité des prix nets d'une fiche :
 * - `price_valid_until` : la plus proche des fins de validité de ses
 *   déclinaisons actives (recalculée par `ProductVariantService`) ;
 * - `marking_price_valid_until` : fin de validité de la grille de marquage du
 *   fournisseur (Midocean : `printpricelist.pricelist_valid_until`).
 * `null` = inconnue ou sans échéance.
 */
export default class extends BaseSchema {
  protected tableName = 'products'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.date('price_valid_until').nullable()
      table.date('marking_price_valid_until').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumns('price_valid_until', 'marking_price_valid_until')
    })
  }
}
