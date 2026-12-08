import { BaseSchema } from '@adonisjs/lucid/schema'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import {
  planReferenceNumbering,
  type ReferenceNumberingRow,
} from '#shared/helpers/product_reference'

/** Lignes mises à jour par requête lors de la renumérotation. */
const BATCH_SIZE = 1000

/**
 * Référence interne numérotée : `<PRÉFIXE>-<NUMÉRO>` (`PFC-000123`) au lieu
 * de `<PRÉFIXE>-<RÉFÉRENCE FOURNISSEUR>` (migration 048, déjà déployée).
 *
 * - `suppliers.reference_counter` : dernier numéro attribué chez ce
 *   fournisseur (incrémenté par le hook de création du modèle `Product`).
 * - Produits existants renumérotés de 1 à n chez chaque fournisseur, par `id`
 *   croissant ; le compteur vaut ensuite le nombre de produits.
 *
 * Les références passent d'abord par une valeur temporaire unique : un ancien
 * format peut coïncider avec un nouveau (`PFC-000001` comme référence
 * fournisseur), ce que l'index unique refuserait en cours de mise à jour.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('suppliers', (table) => {
      table.integer('reference_counter').notNullable().defaultTo(0)
    })

    this.defer(async (db) => {
      await this.renumberProducts(db)
      await db.rawQuery(
        `UPDATE suppliers AS s
         SET reference_counter = (SELECT count(*) FROM products p WHERE p.supplier_id = s.id)`
      )
    })
  }

  async down() {
    // Retour à l'ancien format `<PRÉFIXE>-<RÉFÉRENCE FOURNISSEUR>`.
    this.defer(async (db) => {
      await this.useTemporaryReferences(db)
      await db.rawQuery(
        `UPDATE products AS p
         SET reference = s.reference_prefix || '-' || p.supplier_reference
         FROM suppliers s
         WHERE s.id = p.supplier_id`
      )
    })
    this.schema.alterTable('suppliers', (table) => {
      table.dropColumn('reference_counter')
    })
  }

  /** Calcule et écrit la référence numérotée de chaque produit, par lots. */
  private async renumberProducts(db: QueryClientContract) {
    const { rows } = await db.rawQuery<{
      rows: { id: number; supplier_id: number; reference_prefix: string }[]
    }>(`
      SELECT p.id, p.supplier_id, s.reference_prefix
      FROM products p
      JOIN suppliers s ON s.id = p.supplier_id
      ORDER BY p.id
    `)
    const prefixes = new Map(rows.map((row) => [row.supplier_id, row.reference_prefix]))
    const planned = planReferenceNumbering(
      rows.map((row) => ({ id: row.id, supplierId: row.supplier_id })),
      prefixes
    )
    const batches = Array.from({ length: Math.ceil(planned.length / BATCH_SIZE) }, (_, index) =>
      planned.slice(index * BATCH_SIZE, (index + 1) * BATCH_SIZE)
    )

    await this.useTemporaryReferences(db)
    // Lots séquentiels : une seule connexion (transaction de migration).
    await batches.reduce(
      (previous, batch) => previous.then(() => this.writeBatch(db, batch)),
      Promise.resolve()
    )
  }

  /** Référence temporaire unique (`~<id>`), hors des deux formats. */
  private async useTemporaryReferences(db: QueryClientContract) {
    await db.rawQuery(`UPDATE products SET reference = '~' || id`)
  }

  /** Une requête `UPDATE … FROM (VALUES …)` par lot. */
  private async writeBatch(db: QueryClientContract, batch: ReferenceNumberingRow[]) {
    const values = batch.map(() => '(?::int, ?)').join(', ')
    const bindings = batch.flatMap((row) => [row.id, row.reference])
    await db.rawQuery(
      `UPDATE products AS p
       SET reference = v.reference
       FROM (VALUES ${values}) AS v(id, reference)
       WHERE p.id = v.id`,
      bindings
    )
  }
}
