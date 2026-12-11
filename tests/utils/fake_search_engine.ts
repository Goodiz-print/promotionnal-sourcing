import app from '@adonisjs/core/services/app'
import searchConfig from '#config/search'
import SearchEngine from '#services/search/search_engine'
import AdminProductSearchEngine from '#services/search/admin_product_search_engine'
import FakeAdminProductSearchEngine from '#tests/utils/fake_admin_product_search_engine'
import type { SearchEngineInfo } from '#shared/types/admin_search'
import type {
  FacetDistribution,
  FacetDistributionRequest,
  ProductSearchDocument,
  ProductSearchHits,
  ProductSearchRequest,
} from '#shared/types/search'

/**
 * Moteur de recherche factice : enregistre ce que l'application lui envoie et
 * répond ce qu'on lui a dit de répondre. Sert à vérifier le code applicatif
 * (synchronisation, recherche, rechargement) sans Meilisearch.
 */
export default class FakeSearchEngine extends SearchEngine {
  enabled = true
  upserted: ProductSearchDocument[][] = []
  removed: number[][] = []
  replaced: ProductSearchDocument[][] = []
  requests: ProductSearchRequest[] = []
  /** Reponse de `search` ; `Error` pour simuler un moteur injoignable. */
  hits: ProductSearchHits | Error = { ids: [], total: 0 }
  /**
   * Réponse calculée par requête (prioritaire sur `hits`) : pour répondre
   * différemment selon le filtre — recherche sans résultat, variantes relâchées.
   */
  respond?: (request: ProductSearchRequest) => ProductSearchHits
  /** Simule une API d'embeddings indisponible : seules les requetes semantiques echouent. */
  failSemantic = false
  /** Simule un index sans embedder `image` : seules les recherches par vecteur echouent. */
  failVector = false
  /** Reponse de `facetDistribution` ; `Error` pour simuler un moteur injoignable. */
  distribution: FacetDistribution | Error = {}
  facetRequests: FacetDistributionRequest[] = []
  /** Nombre d'appels a `refreshSettings`. */
  settingsRefreshed = 0
  /** Erreur levee par `refreshSettings` : simule des reglages refuses par le moteur. */
  settingsError?: Error
  /** Reponse de `inspect` ; `Error` pour simuler un moteur injoignable. */
  info: SearchEngineInfo | Error = { indexExists: true, documents: 0, indexing: false, tasks: [] }
  /** Identifiants que contient l'index (`documentIds`) ; `Error` pour un moteur injoignable. */
  indexedDocumentIds: number[] | Error = []

  async upsert(documents: ProductSearchDocument[]) {
    if (documents.length > 0) this.upserted.push(documents)
  }

  async remove(ids: number[]) {
    if (ids.length > 0) this.removed.push(ids)
  }

  async search(request: ProductSearchRequest): Promise<ProductSearchHits> {
    this.requests.push(request)
    if (this.failSemantic && request.semanticRatio > 0) throw new Error('embedding API unavailable')
    if (this.failVector && request.vector) throw new Error('image embedder unavailable')
    if (this.hits instanceof Error) throw this.hits
    return this.respond ? this.respond(request) : this.hits
  }

  async facetDistribution(request: FacetDistributionRequest): Promise<FacetDistribution> {
    this.facetRequests.push(request)
    if (this.failSemantic && (request.semanticRatio ?? 0) > 0) {
      throw new Error('embedding API unavailable')
    }
    if (this.distribution instanceof Error) throw this.distribution
    return this.distribution
  }

  async replaceAll(batches: AsyncIterable<ProductSearchDocument[]>) {
    let count = 0
    for await (const batch of batches) {
      this.replaced.push(batch)
      count += batch.length
    }
    return count
  }

  async refreshSettings(): Promise<void> {
    this.settingsRefreshed++
    if (this.settingsError) throw this.settingsError
  }

  async inspect(): Promise<SearchEngineInfo> {
    if (this.info instanceof Error) throw this.info
    return this.info
  }

  async *documentIds(): AsyncGenerator<number[]> {
    if (this.indexedDocumentIds instanceof Error) throw this.indexedDocumentIds
    if (this.indexedDocumentIds.length > 0) yield this.indexedDocumentIds
  }

  /** Requetes de recherche par image (vecteur fourni par l'application). */
  get vectorRequests(): ProductSearchRequest[] {
    return this.requests.filter((request) => request.vector !== undefined)
  }

  get indexedIds(): number[] {
    return this.upserted.flat().map((document) => document.id)
  }
}

/** État à restaurer après un test qui bascule le moteur. */
export interface FakeEngineHandle {
  engine: FakeSearchEngine
  /** Index du back-office (#340), basculé avec l'index public. */
  admin: FakeAdminProductSearchEngine
  restore(): void
}

/**
 * Active (ou désactive) la recherche avec un moteur factice. À restaurer en fin
 * de test — dans un hook de groupe, `restore` est renvoyé par `each.setup`.
 */
export function installFakeEngine(enabled = true): FakeEngineHandle {
  const engine = new FakeSearchEngine()
  engine.enabled = enabled
  const admin = new FakeAdminProductSearchEngine()
  admin.enabled = enabled
  const previous = { enabled: searchConfig.enabled, batchSize: searchConfig.batchSize }
  searchConfig.enabled = enabled
  app.container.swap(SearchEngine, () => engine)
  app.container.swap(AdminProductSearchEngine, () => admin)

  return {
    engine,
    admin,
    restore() {
      searchConfig.enabled = previous.enabled
      searchConfig.batchSize = previous.batchSize
      app.container.restore(SearchEngine)
      app.container.restore(AdminProductSearchEngine)
    },
  }
}
