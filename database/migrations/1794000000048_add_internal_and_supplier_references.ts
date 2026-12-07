import { BaseSchema } from '@adonisjs/lucid/schema'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import {
  assignSupplierPrefixes,
  INTERNAL_REFERENCE_MAX_LENGTH,
  planReferenceBackfill,
  REFERENCE_PREFIX_MAX_LENGTH,
  SUPPLIER_REFERENCE_MAX_LENGTH,
  type ReferenceBackfillRow,
} from '#shared/helpers/product_reference'

/** Lignes mises à jour par requête lors du backfill des produits. */
const BATCH_SIZE = 1000

/**
 * Référence interne et référence fournisseur des produits.
 *
 * - `suppliers.reference_prefix` : préfixe propre au fournisseur (3 caractères
 *   de son nom, plus en cas de collision), figé à sa création.
 * - `products.supplier_reference` : référence du produit chez le fournisseur.
 * - `products.reference` devient la référence interne
 *   `<PRÉFIXE>-<RÉFÉRENCE FOURNISSEUR>`, unique sur toute la plateforme.
 *
 * Backfill : préfixes attribués par `id` croissant (nom `fr`, sinon `en`,
 * sinon une autre langue, sinon le slug), référence fournisseur reprise de
 * `external_id`, sinon de l'ancienne `reference`, sinon du slug en majuscules.
 * Les règles de calcul vivent dans `shared/helpers/product_reference.ts`.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('suppliers', (table) => {
      table.string('reference_prefix', REFERENCE_PREFIX_MAX_LENGTH).nullable()
    })
    this.schema.alterTable('products', (table) => {
      table.string('supplier_reference', SUPPLIER_REFERENCE_MAX_LENGTH).nullable()
    })

    this.defer(async (db) => {
      const prefixes = await this.backfillSupplierPrefixes(db)
      await this.backfillProductReferences(db, prefixes)
    })

    this.schema.alterTable('suppliers', (table) => {
      table.string('reference_prefix', REFERENCE_PREFIX_MAX_LENGTH).notNullable().alter()
      table.unique(['reference_prefix'])
    })
    this.schema.alterTable('products', (table) => {
      table.string('supplier_reference', SUPPLIER_REFERENCE_MAX_LENGTH).notNullable().alter()
      table.string('reference', INTERNAL_REFERENCE_MAX_LENGTH).notNullable().alter()
      table.unique(['supplier_id', 'supplier_reference'])
      table.unique(['reference'])
    })
  }

  async down() {
    this.schema.alterTable('products', (table) => {
      table.dropUnique(['reference'])
      table.dropUnique(['supplier_id', 'supplier_reference'])
    })
    // Retour à l'ancien usage : `reference` reprend la référence fournisseur.
    this.defer(async (db) => {
      await db.rawQuery('UPDATE products SET reference = supplier_reference')
    })
    this.schema.alterTable('products', (table) => {
      table.string('reference', 100).nullable().alter()
      table.dropColumn('supplier_reference')
    })
    this.schema.alterTable('suppliers', (table) => {
      table.dropUnique(['reference_prefix'])
      table.dropColumn('reference_prefix')
    })
  }

  /** Attribue un préfixe à chaque fournisseur ; renvoie `id → préfixe`. */
  private async backfillSupplierPrefixes(db: QueryClientContract): Promise<Map<number, string>> {
    const { rows } = await db.rawQuery<{ rows: { id: number; name: string }[] }>(`
      SELECT s.id,
             COALESCE(
               (SELECT name FROM supplier_translations t WHERE t.supplier_id = s.id AND t.locale = 'fr'),
               (SELECT name FROM supplier_translations t WHERE t.supplier_id = s.id AND t.locale = 'en'),
               (SELECT name FROM supplier_translations t WHERE t.supplier_id = s.id ORDER BY t.id LIMIT 1),
               s.slug
             ) AS name
      FROM suppliers s
      ORDER BY s.id
    `)
    const prefixes = assignSupplierPrefixes(rows)
    if (prefixes.size === 0) return prefixes

    // Une seule requête : la transaction de migration n'a qu'une connexion.
    const entries = [...prefixes.entries()]
    await db.rawQuery(
      `UPDATE suppliers AS s
       SET reference_prefix = v.reference_prefix
       FROM (VALUES ${entries.map(() => '(?::int, ?)').join(', ')}) AS v(id, reference_prefix)
       WHERE s.id = v.id`,
      entries.flat()
    )
    return prefixes
  }

  /** Calcule et écrit référence fournisseur et référence interne de chaque produit. */
  private async backfillProductReferences(db: QueryClientContract, prefixes: Map<number, string>) {
    const { rows } = await db.rawQuery<{
      rows: { id: number; supplier_id: number; source: string }[]
    }>(`
      SELECT id, supplier_id, COALESCE(external_id, reference, UPPER(slug)) AS source
      FROM products
      ORDER BY id
    `)
    const planned = planReferenceBackfill(
      rows.map((row) => ({ id: row.id, supplierId: row.supplier_id, source: row.source })),
      prefixes
    )
    const batches = Array.from({ length: Math.ceil(planned.length / BATCH_SIZE) }, (_, index) =>
      planned.slice(index * BATCH_SIZE, (index + 1) * BATCH_SIZE)
    )
    // Lots séquentiels : une seule connexion (transaction de migration).
    await batches.reduce(
      (previous, batch) => previous.then(() => this.writeBatch(db, batch)),
      Promise.resolve()
    )
  }

  /** Une requête `UPDATE … FROM (VALUES …)` par lot. */
  private async writeBatch(db: QueryClientContract, batch: ReferenceBackfillRow[]) {
    const values = batch.map(() => '(?::int, ?, ?)').join(', ')
    const bindings = batch.flatMap((row) => [row.id, row.supplierReference, row.reference])
    await db.rawQuery(
      `UPDATE products AS p
       SET supplier_reference = v.supplier_reference, reference = v.reference
       FROM (VALUES ${values}) AS v(id, supplier_reference, reference)
       WHERE p.id = v.id`,
      bindings
    )
  }
}
