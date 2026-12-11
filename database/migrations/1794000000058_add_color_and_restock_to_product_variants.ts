import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Déclinaison telle que la décrit le fournisseur (écart 6 du plan d'extension,
 * complété pour Midocean) : libellé couleur brut, code couleur (« WH »),
 * référence Pantone, et prochain réassort (date et quantité attendue). Toutes
 * nullable. La couleur filtrable reste l'attribut `color` rapproché à l'import.
 */
export default class extends BaseSchema {
  protected tableName = 'product_variants'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('color_label', 255).nullable()
      table.string('color_code', 50).nullable()
      table.string('pantone', 100).nullable()
      table.date('next_arrival_date').nullable()
      table.integer('next_arrival_qty').nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumns(
        'color_label',
        'color_code',
        'pantone',
        'next_arrival_date',
        'next_arrival_qty'
      )
    })
  }
}
