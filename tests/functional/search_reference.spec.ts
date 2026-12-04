import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import searchConfig from '#config/search'
import ProductIndexService from '#services/product_index_service'
import { REFERENCE_QUERIES } from '#services/search/reference_queries'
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
