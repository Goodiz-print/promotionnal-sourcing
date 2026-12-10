import { Meilisearch } from 'meilisearch'
import type { Settings, Task } from 'meilisearch'
import searchConfig from '#config/search'
import AdminProductSearchEngine from '#services/search/admin_product_search_engine'
import { SearchTaskFailedException } from '#exceptions/search_errors'
import { isIndexNotFoundError } from '#shared/helpers/search_engine_errors'
import {
  ADMIN_PRODUCT_SEARCH_MAX_HITS,
  type AdminProductSearchDocument,
} from '#shared/types/admin_product'

/**
 * Réglages de l'index admin (#340) :
 *
 * - champs cherchables, du plus au moins déterminant : une référence trouvée
 *   classe avant un nom ;
 * - **pas de tolérance aux fautes sur les identifiants** (slug, références,
 *   SKU) : `PS-0012` ne doit pas ramener `PS-0013` ;
 * - **aucun embedder** (aucun réglage `embedders`) : l'équipe plateforme cherche
 *   un identifiant ou un nom, les mots-clés suffisent, et l'index se reconstruit
 *   sans calcul de vecteurs ;
 * - `maxTotalHits` relevé au plafond de la recherche admin : la liste est
 *   ensuite filtrée et paginée par PostgreSQL.
 */
export const ADMIN_PRODUCT_INDEX_SETTINGS: Settings = {
  searchableAttributes: ['reference', 'supplierReference', 'skus', 'slug', 'names'],
  filterableAttributes: [],
  sortableAttributes: [],
  typoTolerance: {
    disableOnAttributes: ['reference', 'supplierReference', 'skus', 'slug'],
  },
  pagination: { maxTotalHits: ADMIN_PRODUCT_SEARCH_MAX_HITS },
}

/**
 * Index admin dans Meilisearch (instance partagée avec l'index public, index
 * `admin_products_<NODE_ENV>`). Le client est créé à la première utilisation.
 *
 * **Seul `replaceAll` (`search:reindex-admin`) crée l'index et pose ses
 * réglages.** Tant qu'il n'existe pas, les écritures ciblées sont ignorées :
 * sinon le premier produit modifié créerait un index presque vide, que la
 * recherche admin croirait complet. Index absent → la recherche lève et
 * `AdminProductService` retombe sur PostgreSQL.
 */
export default class MeilisearchAdminProductEngine extends AdminProductSearchEngine {
  readonly enabled = true

  #client?: Meilisearch
  /** Mémorise seulement « l'index existe » : un index absent est revérifié à chaque écriture. */
  #exists = false

  async upsert(documents: AdminProductSearchDocument[]): Promise<void> {
    if (documents.length === 0) return
    if (!(await this.indexExists())) return
    await this.addDocuments(searchConfig.adminIndex, documents)
  }

  async remove(ids: number[]): Promise<void> {
    if (ids.length === 0) return
    if (!(await this.indexExists())) return
    const task = await this.client.index(searchConfig.adminIndex).deleteDocuments(ids)
    await this.waitFor(task.taskUid)
  }

  async search(query: string, limit: number): Promise<number[]> {
    // Une recherche ne crée rien. Index absent (pas encore de
    // `search:reindex-admin`) : erreur, l'appelant retombe sur PostgreSQL.
    const response = await this.client.index(searchConfig.adminIndex).search(query, {
      limit,
      attributesToRetrieve: ['id'],
      // Tous les mots exigés, comme le motif `ILIKE` d'une seule chaîne.
      matchingStrategy: 'all',
    })
    return response.hits.map((hit) => Number(hit.id))
  }

  /**
   * L'index est construit à côté (`<index>_next`) puis échangé avec l'actif ;
   * au premier passage, l'index temporaire est **renommé** : l'actif n'existe
   * jamais vide, la recherche reste servie par PostgreSQL jusqu'au bout.
   */
  async replaceAll(batches: AsyncIterable<AdminProductSearchDocument[]>): Promise<number> {
    const liveExists = await this.indexExists()
    const staging = `${searchConfig.adminIndex}_next`

    // Un index temporaire laissé par un passage interrompu repart de zéro.
    await this.client.deleteIndexIfExists(staging)
    await this.createIndexWithSettings(staging)
    try {
      const count = await this.addAll(staging, batches[Symbol.asyncIterator](), 0)
      // `rename` : le premier index de la paire prend le nom du second (absent).
      const swap = await this.client.swapIndexes([
        liveExists
          ? { indexes: [searchConfig.adminIndex, staging], rename: false }
          : { indexes: [staging, searchConfig.adminIndex], rename: true },
      ])
      await this.waitFor(swap.taskUid)
      this.#exists = true
      return count
    } finally {
      // Après l'échange, `staging` porte l'ancien contenu (absent après un
      // renommage) ; après un échec, un contenu partiel. Plus d'utilité.
      await this.client.deleteIndexIfExists(staging)
    }
  }

  /**
   * Écrit les lots un par un dans `uid`. Récursif plutôt qu'une boucle (règle
   * « readability ») : la profondeur reste le nombre de lots.
   */
  private async addAll(
    uid: string,
    batches: AsyncIterator<AdminProductSearchDocument[]>,
    count: number
  ): Promise<number> {
    const next = await batches.next()
    if (next.done) return count
    await this.addDocuments(uid, next.value)
    return this.addAll(uid, batches, count + next.value.length)
  }

  /** `addDocuments` remplace le document entier (un nom retiré disparaît). */
  private async addDocuments(uid: string, documents: AdminProductSearchDocument[]): Promise<void> {
    if (documents.length === 0) return
    const task = await this.client.index(uid).addDocuments(documents, { primaryKey: 'id' })
    await this.waitFor(task.taskUid)
  }

  /** L'index actif existe-t-il ? (`true` mémorisé pour la durée du processus.) */
  private async indexExists(): Promise<boolean> {
    if (this.#exists) return true
    try {
      await this.client.getIndex(searchConfig.adminIndex)
      this.#exists = true
      return true
    } catch (error) {
      if (!isIndexNotFoundError(error)) throw error
      return false
    }
  }

  private async createIndexWithSettings(uid: string): Promise<void> {
    await this.createIndex(uid)
    const task = await this.client.index(uid).updateSettings(ADMIN_PRODUCT_INDEX_SETTINGS)
    await this.waitFor(task.taskUid)
  }

  /** Crée l'index (clé primaire `id`) s'il est absent. */
  private async createIndex(uid: string): Promise<void> {
    try {
      await this.client.getIndex(uid)
    } catch (error) {
      if (!isIndexNotFoundError(error)) throw error
      const created = await this.client.createIndex(uid, { primaryKey: 'id' })
      await this.waitFor(created.taskUid)
    }
  }

  private async waitFor(taskUid: number): Promise<void> {
    const task: Task = await this.client.tasks.waitForTask(taskUid, {
      timeout: searchConfig.taskTimeoutMs,
    })
    if (task.status !== 'succeeded') throw new SearchTaskFailedException(task.error?.message)
  }

  private get client(): Meilisearch {
    this.#client ??= new Meilisearch({ host: searchConfig.host!, apiKey: searchConfig.apiKey })
    return this.#client
  }
}
