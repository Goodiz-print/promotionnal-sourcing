import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'
import searchConfig from '#config/search'
import AdminProductSearchEngine from '#services/search/admin_product_search_engine'
import {
  missingDocumentIds,
  toAdminProductSearchDocuments,
} from '#shared/helpers/admin_product_search'
import {
  ADMIN_PRODUCT_SEARCH_MAX_HITS,
  type AdminProductSearchChildRow,
  type AdminProductSearchDocument,
  type AdminProductSearchRow,
} from '#shared/types/admin_product'
import type { ProductSyncResult } from '#shared/types/search'

/**
 * Index de recherche du back-office (#340) : synchronisation depuis PostgreSQL
 * et recherche par mots-clés.
 *
 * Contrairement à l'index public (`ProductIndexService`), **tous** les produits
 * y entrent : inactifs, rejetés, archivés, fiche sans organisation ou
 * organisation archivée. Seul un produit supprimé en sort. Le document ne porte
 * que des champs du produit (slug, références, noms, SKU) : seule une écriture
 * sur le produit le change, et elle émet déjà `ProductChanged`
 * (→ `IndexProductJob`). Le document est reconstruit depuis la base à chaque
 * passage : idempotent et sûr dans le désordre.
 *
 * Lecture par requêtes SQL directes, **sans modèle Lucid** : le service est
 * injecté dans `IndexProductJob`, chargé au boot de la queue (règle DI de
 * `CLAUDE.md`).
 */
@inject()
export default class AdminProductIndexService {
  constructor(private engine: AdminProductSearchEngine) {}

  get enabled(): boolean {
    return this.engine.enabled
  }

  /** Aligne l'index admin sur la base pour ces produits (supprimés → retirés). */
  async sync(productIds: number[]): Promise<ProductSyncResult> {
    const ids = [...new Set(productIds)]
    if (ids.length === 0) return { indexed: 0, removed: 0 }

    const documents = await this.documentsFor(ids)
    const gone = missingDocumentIds(ids, documents)
    await this.engine.upsert(documents)
    await this.engine.remove(gone)
    return { indexed: documents.length, removed: gone.length }
  }

  /**
   * Reconstruit tout l'index admin depuis la base (`search:reindex-admin`), par
   * lots d'identifiants croissants (mémoire bornée), dans un index temporaire
   * échangé atomiquement. Renvoie le nombre de documents indexés.
   */
  async reindexAll(): Promise<number> {
    return this.engine.replaceAll(this.documentsAfter(0))
  }

  /**
   * Identifiants des produits qui correspondent à `query`, par pertinence,
   * `ADMIN_PRODUCT_SEARCH_MAX_HITS` au plus. `null` quand l'index ne peut pas
   * répondre (recherche désactivée, moteur injoignable, index pas encore
   * construit) : l'appelant cherche alors dans PostgreSQL. La panne est loggée.
   */
  async matchingIds(query: string): Promise<number[] | null> {
    if (!this.engine.enabled) return null
    try {
      return await this.engine.search(query, ADMIN_PRODUCT_SEARCH_MAX_HITS)
    } catch (error) {
      logger.warn({ err: error }, 'admin product search unavailable, falling back to PostgreSQL')
      return null
    }
  }

  /**
   * Documents des produits d'identifiant supérieur à `afterId`, lot par lot.
   * Récursif plutôt qu'une boucle (règle « readability ») : la profondeur reste
   * le nombre de lots.
   */
  private async *documentsAfter(afterId: number): AsyncGenerator<AdminProductSearchDocument[]> {
    const rows: { id: number }[] = await db
      .from('products')
      .where('id', '>', afterId)
      .orderBy('id')
      .limit(searchConfig.batchSize)
      .select('id')
    if (rows.length === 0) return

    const ids = rows.map((row) => row.id)
    yield await this.documentsFor(ids)
    yield* this.documentsAfter(ids[ids.length - 1])
  }

  /** Documents des produits existants parmi ces identifiants. */
  private async documentsFor(ids: number[]): Promise<AdminProductSearchDocument[]> {
    const [products, names, skus] = await Promise.all([
      this.productRows(ids),
      this.childRows('product_translations', 'name', ids),
      this.childRows('product_variants', 'sku', ids),
    ])
    return toAdminProductSearchDocuments({ products, names, skus })
  }

  private productRows(ids: number[]): Promise<AdminProductSearchRow[]> {
    return db
      .from('products')
      .whereIn('id', ids)
      .orderBy('id')
      .select('id', 'slug', 'reference', 'supplier_reference')
  }

  private childRows(
    table: 'product_translations' | 'product_variants',
    column: 'name' | 'sku',
    ids: number[]
  ): Promise<AdminProductSearchChildRow[]> {
    // Ordre de saisie : un document identique d'un passage à l'autre.
    return db
      .from(table)
      .whereIn('product_id', ids)
      .orderBy('id')
      .select('product_id', `${column} as value`)
  }
}
