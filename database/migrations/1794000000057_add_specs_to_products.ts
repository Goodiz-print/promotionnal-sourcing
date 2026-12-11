import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Caractéristiques physiques d'une fiche, fournies par les flux fournisseurs
 * (Midocean en référence) : dimensions du produit en millimètres et leur texte
 * brut (« 38X42CM », quand le flux ne les donne pas séparées), poids net d'une
 * pièce en grammes, contenance en millilitres, genre brut (« Hommes »).
 * Toutes nullable : un fournisseur qui ne les expose pas les laisse vides.
 */
export default class extends BaseSchema {
  protected tableName = 'products'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.integer('length_mm').nullable()
      table.integer('width_mm').nullable()
      table.integer('height_mm').nullable()
      table.integer('diameter_mm').nullable()
      table.string('dimensions_raw', 255).nullable()
      table.integer('net_weight_g').nullable()
      table.integer('capacity_ml').nullable()
      table.string('gender', 50).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumns(
        'length_mm',
        'width_mm',
        'height_mm',
        'diameter_mm',
        'dimensions_raw',
        'net_weight_g',
        'capacity_ml',
        'gender'
      )
    })
  }
}
