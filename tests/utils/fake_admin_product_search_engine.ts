import AdminProductSearchEngine from '#services/search/admin_product_search_engine'
import type { AdminProductSearchDocument } from '#shared/types/admin_product'

/**
 * Index admin factice (#340) : enregistre ce que l'application lui envoie et
 * répond ce qu'on lui a dit de répondre, sans Meilisearch.
 */
export default class FakeAdminProductSearchEngine extends AdminProductSearchEngine {
  enabled = true
  upserted: AdminProductSearchDocument[][] = []
  removed: number[][] = []
  replaced: AdminProductSearchDocument[][] = []
  queries: { query: string; limit: number }[] = []
  /** Réponse de `search` ; `Error` pour simuler un moteur injoignable ou un index absent. */
  hits: number[] | Error = []

  async upsert(documents: AdminProductSearchDocument[]) {
    if (documents.length > 0) this.upserted.push(documents)
  }

  async remove(ids: number[]) {
    if (ids.length > 0) this.removed.push(ids)
  }

  async replaceAll(batches: AsyncIterable<AdminProductSearchDocument[]>) {
    const all = await Array.fromAsync(batches)
    this.replaced.push(...all)
    return all.reduce((total, batch) => total + batch.length, 0)
  }

  async search(query: string, limit: number) {
    this.queries.push({ query, limit })
    if (this.hits instanceof Error) throw this.hits
    return this.hits
  }

  get indexedIds(): number[] {
    return this.upserted.flat().map((document) => document.id)
  }
}
