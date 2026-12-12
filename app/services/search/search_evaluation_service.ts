import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import searchConfig from '#config/search'
import AttributeValue from '#models/attribute_value'
import Category from '#models/category'
import Product from '#models/product'
import ImageEmbeddingProvider from '#services/image_embedding/image_embedding_provider'
import ImageEmbeddingService from '#services/image_embedding_service'
import ProductSearchService, { type CatalogueSearchOptions } from '#services/product_search_service'
import { sequentially } from '#shared/helpers/async'
import { skippedResult } from '#shared/helpers/search_evaluation'
import { IMAGE_SELF_QUERY_RANK } from '#shared/types/image_search'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import type { ModelPaginatorContract } from '@adonisjs/lucid/types/model'
import { REFERENCE_QUERIES } from '#services/search/reference_queries'
import type {
  ReferenceQuery,
  ReferenceQueryResult,
  ReferenceQueryValue,
  SearchEvaluationReport,
} from '#shared/types/search'
import type { SearchTrace } from '#shared/types/search_event'

/** Nombre de résultats pris en compte pour le rappel. */
const RANK_CUTOFF = 10

/**
 * Rejoue le jeu de requêtes de référence (ADR 0002, décision 8) à travers le
 * **vrai** chemin de recherche de l'application (`ProductSearchService`) : ce
 * qu'on mesure est ce que verrait un acheteur, rechargement PostgreSQL compris.
 *
 * Sert à choisir le modèle d'embeddings, le ratio sémantique et la quantification
 * par la mesure, et à détecter une régression quand le pipeline change.
 */
@inject()
export default class SearchEvaluationService {
  constructor(
    private search: ProductSearchService,
    private imageEmbeddings: ImageEmbeddingService,
    private imageProvider: ImageEmbeddingProvider
  ) {}

  /**
   * Sans liste fournie : le jeu versionné, suivi des requêtes image dérivées de
   * l'index (`selfImageQueries`). Une requête après l'autre : on mesure des latences.
   */
  async evaluate(queries?: ReferenceQuery[]): Promise<SearchEvaluationReport> {
    const all = queries ?? [...REFERENCE_QUERIES, ...(await this.selfImageQueries())]
    return SearchEvaluationService.summarize(await sequentially(all, (query) => this.run(query)))
  }

  /** Synthèse d'une série de résultats (rappel moyen, latences p50 / p95). */
  static summarize(results: ReferenceQueryResult[]): SearchEvaluationReport {
    const evaluated = results.filter((result) => result.status !== 'skipped')
    const latencies = evaluated.map((result) => result.latencyMs).sort((a, b) => a - b)
    const mean = evaluated.reduce((sum, result) => sum + result.recallAt10, 0)

    return {
      results,
      recallAt10: evaluated.length > 0 ? mean / evaluated.length : 0,
      passed: results.filter((result) => result.status === 'passed').length,
      failed: results.filter((result) => result.status === 'failed').length,
      skipped: results.filter((result) => result.status === 'skipped').length,
      latencyP50Ms: SearchEvaluationService.percentile(latencies, 0.5),
      latencyP95Ms: SearchEvaluationService.percentile(latencies, 0.95),
    }
  }

  /** Percentile « rang le plus proche » d'une série triée ; 0 si vide. */
  static percentile(sorted: number[], fraction: number): number {
    if (sorted.length === 0) return 0
    const rank = Math.ceil(fraction * sorted.length) - 1
    return sorted[Math.min(Math.max(rank, 0), sorted.length - 1)]
  }

  /** Verdict d'une requête à partir de ce que la recherche a renvoyé. */
  static judge(
    query: ReferenceQuery,
    returned: string[]
  ): Pick<ReferenceQueryResult, 'status' | 'recallAt10' | 'missing' | 'unexpected'> {
    const top = returned.slice(0, query.rank ?? RANK_CUTOFF)
    const missing = query.expected.filter((slug) => !top.includes(slug))
    const unexpected = returned.filter((slug) => !query.expected.includes(slug))
    const recallAt10 =
      query.expected.length === 0
        ? 1
        : (query.expected.length - missing.length) / query.expected.length
    const passed = missing.length === 0 && (!query.exact || unexpected.length === 0)

    return { status: passed ? 'passed' : 'failed', recallAt10, missing, unexpected }
  }

  private async run(query: ReferenceQuery): Promise<ReferenceQueryResult> {
    if (query.kind === 'image') return this.runImage(query)
    if (query.requiresEmbeddings && !searchConfig.embedder.enabled) return skippedResult(query)

    const options = await this.options(query)
    return this.measure(query, (trace) => this.search.search(options, trace))
  }

  /**
   * Requête du jeu **image** (ADR 0007) : par le vecteur de l'image d'une fiche
   * (`imageOf`) ou par un texte projeté dans l'espace des images. Ignorée tant
   * que la similarité est éteinte, ou qu'aucune fiche attendue n'a d'image
   * vectorisée (`search:embed-images`).
   */
  private async runImage(query: ReferenceQuery): Promise<ReferenceQueryResult> {
    const vector = await this.imageQueryVector(query)
    if (!vector) return skippedResult(query)

    const options = await this.options({ ...query, query: '' })
    return this.measure(query, (trace) => this.search.similar(options, vector, trace))
  }

  /** Vecteur d'une requête image, ou `null` si elle ne peut pas être évaluée. */
  private async imageQueryVector(query: ReferenceQuery): Promise<number[] | null> {
    if (!this.imageEmbeddings.enabled) return null

    const slugs = [...new Set([...query.expected, ...(query.imageOf ? [query.imageOf] : [])])]
    const products = await Product.query().whereIn('slug', slugs).select('id', 'slug')
    const vectors = await this.imageEmbeddings.vectorsFor(products.map((product) => product.id))
    if (vectors.size === 0) return null
    if (!query.imageOf) return this.textVector(query.query)

    const source = products.find((product) => product.slug === query.imageOf)
    return vectors.get(source?.id ?? 0)?.[0] ?? null
  }

  /**
   * Requêtes image **dérivées de l'index** : chaque fiche qui a une image
   * vectorisée doit se retrouver elle-même parmi les premières quand on cherche
   * par cette image (pas forcément en tête : deux fiches peuvent partager une photo). Leurs scores donnent la distribution de l'embedder `image`.
   */
  async selfImageQueries(limit: number = RANK_CUTOFF): Promise<ReferenceQuery[]> {
    if (!this.imageEmbeddings.enabled) return []

    const ids = await this.imageEmbeddings.productIdsAfter(0, limit)
    const products = await Product.query().whereIn('id', ids).select('id', 'slug').orderBy('id')
    return products.map((product) => ({
      id: `img-self-${product.slug}`,
      kind: 'image' as const,
      query: `image:${product.slug}`,
      imageOf: product.slug,
      expected: [product.slug],
      rank: IMAGE_SELF_QUERY_RANK,
    }))
  }

  /** Texte projeté dans l'espace des images ; `null` (requête ignorée) si le fournisseur échoue. */
  private async textVector(text: string): Promise<number[] | null> {
    try {
      return await this.imageProvider.embedText(text)
    } catch (error) {
      logger.warn({ err: error }, 'search evaluation: text could not be embedded, query skipped')
      return null
    }
  }

  /** Lance la recherche, la chronomètre et juge ce qu'elle a renvoyé. */
  private async measure(
    query: ReferenceQuery,
    search: (trace: SearchTrace) => Promise<ModelPaginatorContract<Product> | null>
  ): Promise<ReferenceQueryResult> {
    const startedAt = performance.now()
    const trace: SearchTrace = {}
    const page = await search(trace)
    const latencyMs = performance.now() - startedAt

    // `null` : le moteur n'a pas répondu (inerte ou injoignable). Une évaluation
    // qui retomberait sur PostgreSQL ne mesurerait pas le pipeline Meilisearch.
    if (!page) throw new Error('Meilisearch unavailable: nothing to evaluate')

    const products = page.all()
    const returned = products.map((product) => product.slug)
    return {
      id: query.id,
      kind: query.kind,
      query: query.query,
      ...SearchEvaluationService.judge(query, returned),
      returned,
      scores: products.map((product) => trace.scores?.[product.id] ?? null),
      latencyMs,
    }
  }

  /** Recherche du catalogue pour cette requête : son terme et ses filtres, rien d'autre. */
  private async options(query: ReferenceQuery): Promise<CatalogueSearchOptions> {
    return {
      ...EMPTY_CATALOGUE_FILTERS,
      search: query.query,
      categoryId: await this.categoryId(query.category),
      originZones: query.originZones ?? [],
      attributeValueIds: await this.attributeValueIds(query.attributes ?? []),
      page: 1,
      perPage: RANK_CUTOFF,
    }
  }

  private async categoryId(slug: string | undefined): Promise<number | null> {
    if (!slug) return null
    const category = await Category.findByOrFail('slug', slug)
    return category.id
  }

  /** Identifiants des valeurs désignées par attribut + valeur ; une valeur inconnue fait échouer. */
  private async attributeValueIds(values: ReferenceQueryValue[]): Promise<number[]> {
    const found = await sequentially(values, ({ attribute, value }) =>
      AttributeValue.query()
        .where('slug', value)
        .whereHas('attribute', (owner) => owner.where('slug', attribute))
        .firstOrFail()
    )
    return found.map((row) => row.id)
  }
}
