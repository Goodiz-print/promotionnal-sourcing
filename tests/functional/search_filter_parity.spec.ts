import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import searchConfig from '#config/search'
import CatalogueFilterService from '#services/catalogue_filter_service'
import ProductCatalogueService from '#services/product_catalogue_service'
import ProductIndexService from '#services/product_index_service'
import SearchEngine from '#services/search/search_engine'
import { FLAG_FACET_VALUE, facetField } from '#shared/types/search'
import {
  FILTER_CASES,
  caseFilters,
  createFilterFixtures,
  type FilterFixtures,
} from '#tests/utils/catalogue_filter_fixtures'
import { useDatabase } from '#tests/utils/setup'

/**
 * Parité des filtres entre Meilisearch et PostgreSQL (ADR 0009) contre un
 * **vrai** moteur : on indexe un petit catalogue, puis chaque cas de
 * `FILTER_CASES` doit rendre les mêmes produits par le moteur
 * (`buildProductFilter`) et par la base (`applyProductFilter`), à partir du
 * même filtre résolu.
 *
 * Nécessite `MEILISEARCH_HOST` (job CI `test-search`, ou `docker compose up -d`
 * en local) ; ignorée sinon, pour que `pnpm test` reste autonome.
 */
const SKIP_REASON = 'MEILISEARCH_HOST absent : Meilisearch non joignable'

test.group('Filtres du catalogue — parité moteur / PostgreSQL (Meilisearch réel)', (group) => {
  useDatabase(group, { seed: 'full', perTest: false })

  let fixtures: FilterFixtures

  group.setup(async () => {
    if (!searchConfig.enabled) return
    fixtures = await createFilterFixtures()
    const index = await app.container.make(ProductIndexService)
    await index.reindexAll()
  })

  /** Produits du petit catalogue retenus par le moteur pour ces filtres. */
  async function engineIds(entry: (typeof FILTER_CASES)[number]): Promise<number[]> {
    const [engine, catalogueFilters] = await Promise.all([
      app.container.make(SearchEngine),
      app.container.make(CatalogueFilterService),
    ])
    const filter = await catalogueFilters.engineFilter(caseFilters(entry, fixtures))
    const hits = await engine.search({
      query: '',
      semanticRatio: 0,
      filter: { ...filter, ids: Object.values(fixtures.products) },
      page: 1,
      perPage: 50,
    })
    return hits.ids
  }

  async function databaseIds(entry: (typeof FILTER_CASES)[number]): Promise<number[]> {
    const catalogue = await app.container.make(ProductCatalogueService)
    const products = await catalogue.matching(
      caseFilters(entry, fixtures),
      Object.values(fixtures.products)
    )
    return products.map((product) => product.id)
  }

  FILTER_CASES.forEach((entry) => {
    test(entry.title, async ({ assert }) => {
      const [fromEngine, fromDatabase] = await Promise.all([engineIds(entry), databaseIds(entry)])

      assert.sameMembers(fromEngine, fromDatabase)
      assert.sameMembers(
        fromEngine,
        entry.expected.map((key) => fixtures.products[key])
      )
    }).skip(!searchConfig.enabled, SKIP_REASON)
  })

  test('filtre et compteur sur un slug couvert par le seul motif `attributes.*`', async ({
    assert,
  }) => {
    // Attributs créés par la spec : aucun réglage d'index ne les nomme.
    const engine = await app.container.make(SearchEngine)
    const ids = Object.values(fixtures.products)
    const fields = [fixtures.material.slug, fixtures.marking.slug, fixtures.flag.slug].map(
      facetField
    )

    const distribution = await engine.facetDistribution({
      query: '',
      filter: { ids },
      facets: fields,
    })

    const { material, marking, flag } = fixtures
    assert.deepEqual(distribution[facetField(material.slug)], {
      [material.m1]: 1,
      [material.m2]: 2,
    })
    assert.deepEqual(distribution[facetField(marking.slug)], {
      [marking.t1]: 2,
      [marking.t2]: 2,
    })
    // Un « oui » vaut `[1]` dans le document ; un « non » n'y figure pas.
    assert.deepEqual(distribution[facetField(flag.slug)], { [FLAG_FACET_VALUE]: 1 })

    // Compteur cadré par un filtre sur un autre slug du motif.
    const filtered = await engine.facetDistribution({
      query: '',
      filter: { ids, attributeFlags: [flag.slug] },
      facets: [facetField(material.slug)],
    })
    assert.deepEqual(filtered[facetField(material.slug)], { [material.m1]: 1 })
  }).skip(!searchConfig.enabled, SKIP_REASON)
})
