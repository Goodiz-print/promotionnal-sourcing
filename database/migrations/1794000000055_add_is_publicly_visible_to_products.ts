import { BaseSchema } from '@adonisjs/lucid/schema'
import type { QueryClientContract } from '@adonisjs/lucid/types/database'
import { createIndexesConcurrently, dropIndexesConcurrently } from '#database/concurrent_index'
import {
  planVisibilityChanges,
  productVisibilityRowsSql,
  toProductVisibilityRow,
} from '#shared/helpers/product_visibility'
import type { ConcurrentIndex } from '#shared/types/database'

/** Produits lus et réécrits par requête lors du calcul initial. */
const BATCH_SIZE = 1000

/** Index partiels de navigation du catalogue public (avec et sans catégorie, ordre par slug). */
const PUBLIC_INDEXES: ConcurrentIndex[] = [
  {
    name: 'products_public_category_slug_index',
    table: 'products',
    columns: 'category_id, slug',
    where: 'is_publicly_visible',
  },
  {
    name: 'products_public_slug_index',
    table: 'products',
    columns: 'slug',
    where: 'is_publicly_visible',
  },
]

/**
 * Index de navigation posé par #335 (`1794000000050_add_hot_path_indexes`) :
 * le catalogue ne filtre plus sur `is_active` mais sur `is_publicly_visible`,
 * il est remplacé par `products_public_category_slug_index`. Recréé au
 * rollback.
 */
const SUPERSEDED_INDEX: ConcurrentIndex = {
  name: 'products_active_category_id_slug_index',
  table: 'products',
  columns: 'category_id, slug',
  where: 'is_active',
}

/**
 * Visibilité publique stockée (#337) : `products.is_publicly_visible` remplace
 * les sous-requêtes de modération et d'organisation évaluées pour chaque ligne
 * du catalogue (règle `isProductPubliclyVisible`).
 *
 * 1. Colonne `NOT NULL DEFAULT false` : ajout sans réécriture de la table.
 * 2. Calcul initial par lots, avant le redémarrage : le nouveau code filtre sur
 *    la colonne dès son démarrage. L'ancien code, qui tourne encore quelques
 *    minutes, ne la maintient pas : `node ace product:refresh-visibility` se
 *    relance après le déploiement (`docs/deploiement.md`).
 * 3. Index partiels de navigation construits `CONCURRENTLY` (la table reste
 *    ouverte en écriture), puis retrait de l'index #335 qu'ils remplacent.
 *    Après un échec, la migration se relance telle quelle.
 */
export default class extends BaseSchema {
  static disableTransactions = true

  async up() {
    this.defer(async (db) => {
      await db.rawQuery(
        'ALTER TABLE products ADD COLUMN IF NOT EXISTS is_publicly_visible boolean NOT NULL DEFAULT false'
      )
      await this.backfillFrom(db, 0)
      await createIndexesConcurrently(db, PUBLIC_INDEXES)
      await dropIndexesConcurrently(db, [SUPERSEDED_INDEX.name])
    })
  }

  async down() {
    this.defer(async (db) => {
      await createIndexesConcurrently(db, [SUPERSEDED_INDEX])
      await dropIndexesConcurrently(
        db,
        PUBLIC_INDEXES.map((index) => index.name)
      )
      await db.rawQuery('ALTER TABLE products DROP COLUMN IF EXISTS is_publicly_visible')
    })
  }

  /**
   * Calcul initial (même règle que le service), un lot après `afterId` puis le
   * suivant. Récursif plutôt qu'une boucle (règle « readability ») : la
   * profondeur reste le nombre de lots.
   */
  private async backfillFrom(db: QueryClientContract, afterId: number): Promise<void> {
    const { rows } = await db.rawQuery(productVisibilityRowsSql('batch'), [afterId, BATCH_SIZE])
    const batch = (rows as Record<string, unknown>[]).map(toProductVisibilityRow)
    if (batch.length === 0) return
    const { show } = planVisibilityChanges(batch)
    if (show.length > 0) {
      await db.rawQuery('UPDATE products SET is_publicly_visible = true WHERE id = ANY(?)', [show])
    }
    await this.backfillFrom(db, batch[batch.length - 1].id)
  }
}
