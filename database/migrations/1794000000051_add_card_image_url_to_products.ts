import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * URL de la variante `card` (400 px) de l'image principale, dénormalisée à
 * côté de `products.image_url` (l'original) pour les cartes et vignettes
 * (#334) : les listes l'affichent sans précharger galerie et variantes.
 * `null` tant que la variante n'est pas générée ; l'affichage retombe alors
 * sur l'original.
 *
 * Backfill : variante `card` de l'image de la galerie qui est l'image
 * principale (`secure_url = image_url`). Seules les lignes qui ont une telle
 * variante sont réécrites ; les autres restent à `null` (repli sur
 * l'original) jusqu'au passage du job de variantes. Deux images d'une même
 * galerie de même `secure_url` sont le même fichier (clé sha256) : leurs
 * variantes aussi, l'URL retenue est donc la même.
 */
export default class extends BaseSchema {
  protected tableName = 'products'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('card_image_url', 2048).nullable()
    })

    this.defer(async (db) => {
      await db.rawQuery(`
        UPDATE products AS p
        SET card_image_url = v.url
        FROM product_images AS i
        JOIN product_image_variants AS v
          ON v.product_image_id = i.id AND v.name = 'card'
        WHERE i.product_id = p.id AND i.secure_url = p.image_url
      `)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('card_image_url')
    })
  }
}
