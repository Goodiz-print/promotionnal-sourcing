import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import searchConfig from '#config/search'
import ProductIndexService from '#services/product_index_service'
import { REFERENCE_QUERIES } from '#services/search/reference_queries'
import AdminProductIndexService from '#services/admin_product_index_service'
import AdminProductService from '#services/admin_product_service'
import AdminProductSearchEngine from '#services/search/admin_product_search_engine'
import FakeAdminProductSearchEngine from '#tests/utils/fake_admin_product_search_engine'
import { ProductVariantFactory } from '#database/factories/product_variant_factory'
import SearchEvaluationService from '#services/search/search_evaluation_service'
import { useDatabase } from '#tests/utils/setup'
import { formatScoredResults } from '#shared/helpers/search_evaluation'
import type { SearchEvaluationReport } from '#shared/types/search'

/**
 * Jeu de requêtes de référence (ADR 0002, décision 8) contre un **vrai**
 * Meilisearch : réindexe le seed `full`, rejoue chaque requête à travers le
 * chemin de recherche de l'application et vérifie le verdict.
 *
 * Nécessite `MEILISEARCH_HOST` (jobs CI `test-search` et `test-search-semantic`,
 * ou `docker compose up -d` en local) ; ignorée sinon, pour que `pnpm test` reste
 * autonome. Les requêtes sémantiques ne sont rejouées que si l'embedder est actif
 * (`AI_EMBEDDINGS_ENABLED=true` : le modèle `huggingface` est alors téléchargé par
 * Meilisearch, sans clé).
 */
const SKIP_REASON = 'MEILISEARCH_HOST absent : Meilisearch non joignable'
const SEMANTIC_SKIP_REASON = 'embedder coupé : requête sémantique ignorée'

test.group('Recherche — jeu de référence (Meilisearch réel)', (group) => {
  useDatabase(group, { seed: 'full', perTest: false })

  let report: SearchEvaluationReport

  group.setup(async () => {
    if (!searchConfig.enabled) return
    const index = await app.container.make(ProductIndexService)
    await index.reindexAll()
    const evaluation = await app.container.make(SearchEvaluationService)
    report = await evaluation.evaluate()
  })

  // Mots-clés, fautes de frappe, ET : toujours rejoués. Les requêtes sémantiques ne
  // le sont que si l'embedder est actif (job CI `test-search-semantic`).
  for (const query of REFERENCE_QUERIES) {
    const semantic = Boolean(query.requiresEmbeddings)
    // Requêtes image (ADR 0007) : seulement avec la similarité visuelle active et
    // des images vectorisées — jamais en CI (le seed n'a pas de photos).
    const image = query.kind === 'image'
    const embedderActive = image
      ? searchConfig.imageEmbedder.enabled
      : searchConfig.embedder.enabled
    const active = searchConfig.enabled && (!(semantic || image) || embedderActive)

    test(`${query.id} (${query.kind}) : « ${query.query} »`, ({ assert }) => {
      const result = report.results.find((entry) => entry.id === query.id)!

      assert.equal(
        result.status,
        'passed',
        `manque [${result.missing.join(', ')}], en trop [${result.unexpected.join(', ')}], reçu [${formatScoredResults(result)}]`
      )
    }).skip(
      !active,
      (semantic || image) && searchConfig.enabled ? SEMANTIC_SKIP_REASON : SKIP_REASON
    )
  }

  test('les requêtes sémantiques sont ignorées quand l’embedder est coupé', ({ assert }) => {
    const skipped = report.results.filter((entry) => entry.status === 'skipped')

    assert.sameMembers(
      skipped.map((entry) => entry.id),
      REFERENCE_QUERIES.filter((entry) => entry.requiresEmbeddings || entry.kind === 'image').map(
        (entry) => entry.id
      )
    )
  }).skip(!searchConfig.enabled || searchConfig.embedder.enabled, SKIP_REASON)

  test('le rappel@10 des requêtes évaluées est complet', ({ assert }) => {
    // En cas d'échec, le message donne les scores de toutes les requêtes : c'est
    // la matière du calibrage (seuil de pertinence, distribution de l'embedder).
    const scores = report.results
      .map((entry) => `${entry.id} [${formatScoredResults(entry)}]`)
      .join(' ; ')
    assert.equal(report.failed, 0, scores)
    assert.equal(report.recallAt10, 1)
  }).skip(!searchConfig.enabled, SKIP_REASON)
})

/** Slugs de la liste admin pour un terme (première page de 100). */
async function adminSlugs(search: string): Promise<string[]> {
  const service = await app.container.make(AdminProductService)
  const { paginator } = await service.list({
    search,
    supplierId: null,
    categoryId: null,
    visibility: null,
    quality: null,
    page: 1,
    perPage: 100,
    locale: 'fr',
  })
  return paginator.all().map((product) => product.slug)
}

/** Mêmes slugs, par le repli `ILIKE` (index admin rendu injoignable). */
async function adminSlugsByIlike(search: string): Promise<string[]> {
  const broken = new FakeAdminProductSearchEngine()
  broken.hits = new Error('unreachable')
  app.container.swap(AdminProductSearchEngine, () => broken)
  try {
    return await adminSlugs(search)
  } finally {
    app.container.restore(AdminProductSearchEngine)
  }
}

/** Un produit du seed rattaché à une organisation, avec un nom fr. */
async function seededProductTerms() {
  const row = await db
    .from('products')
    .join('suppliers', 'suppliers.id', 'products.supplier_id')
    .join('organizations', 'organizations.id', 'suppliers.organization_id')
    .join('product_translations', (join) =>
      join
        .on('product_translations.product_id', 'products.id')
        .andOnVal('product_translations.locale', 'fr')
    )
    .orderBy('products.id')
    .select(
      'products.id',
      'products.slug',
      'products.reference',
      'products.supplier_reference',
      'product_translations.name',
      'organizations.name as organization_name'
    )
    .firstOrFail()
  return row as { id: number } & Record<
    'slug' | 'reference' | 'supplier_reference' | 'name' | 'organization_name',
    string
  >
}

test.group('Recherche admin — index Meilisearch réel (#340)', (group) => {
  useDatabase(group, { seed: 'full', perTest: false })

  group.setup(async () => {
    if (!searchConfig.enabled) return
    const index = await app.container.make(AdminProductIndexService)
    await index.reindexAll()
  })

  test('référence, référence fournisseur, nom, SKU, organisation : au moins les résultats ILIKE', async ({
    assert,
  }) => {
    const product = await seededProductTerms()
    // Le seed n'a pas de variante : on en ajoute une, propagée par une synchronisation ciblée.
    const variant = await ProductVariantFactory.merge({ productId: product.id }).create()
    const index = await app.container.make(AdminProductIndexService)
    await index.sync([product.id])
    const terms = [
      product.reference,
      product.supplier_reference,
      product.name,
      variant.sku,
      product.organization_name,
    ]

    // Séquentiel : le repli bascule le moteur du conteneur le temps d'une liste.
    const results = await terms.reduce<
      Promise<{ term: string; viaIndex: string[]; viaIlike: string[] }[]>
    >(
      async (previous, term) => [
        ...(await previous),
        { term, viaIndex: await adminSlugs(term), viaIlike: await adminSlugsByIlike(term) },
      ],
      Promise.resolve([])
    )

    results.forEach(({ term, viaIndex, viaIlike }) => {
      assert.include(viaIndex, product.slug, term)
      assert.includeMembers(viaIndex, viaIlike, term)
    })
  }).skip(!searchConfig.enabled, SKIP_REASON)

  test('une référence ne ramène pas une référence voisine (pas de faute tolérée)', async ({
    assert,
  }) => {
    const product = await seededProductTerms()

    const slugs = await adminSlugs(product.reference)

    assert.deepEqual(slugs, [product.slug])
  }).skip(!searchConfig.enabled, SKIP_REASON)
})
