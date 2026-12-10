import AdminProductSearchEngine from '#services/search/admin_product_search_engine'
import type { AdminProductSearchDocument } from '#shared/types/admin_product'

/**
 * Index admin inerte, lié quand `MEILISEARCH_HOST` est absent (dev, test, CI) :
 * rien n'est indexé ; `AdminProductService` cherche alors dans PostgreSQL.
 */
export default class NullAdminProductSearchEngine extends AdminProductSearchEngine {
  readonly enabled = false

  async upsert(_documents: AdminProductSearchDocument[]): Promise<void> {}

  async remove(_ids: number[]): Promise<void> {}

  async replaceAll(batches: AsyncIterable<AdminProductSearchDocument[]>): Promise<number> {
    // Consomme le flux pour rester symétrique du vrai moteur (compte les documents).
    const sizes = await Array.fromAsync(batches, (batch) => batch.length)
    return sizes.reduce((total, size) => total + size, 0)
  }

  async search(_query: string, _limit: number): Promise<number[]> {
    return []
  }
}
