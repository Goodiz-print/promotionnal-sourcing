import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import ProductCatalogueService from '#services/product_catalogue_service'
import ProductSearchService from '#services/product_search_service'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import {
  FILTER_CASES,
  caseFilters,
  createFilterFixtures,
  type FilterFixtures,
} from '#tests/utils/catalogue_filter_fixtures'
import { installFakeEngine } from '#tests/utils/fake_search_engine'
import { useDatabase } from '#tests/utils/setup'

/**
 * Sémantique des filtres du catalogue côté PostgreSQL (ADR 0009) : OU dans un
 * filtre, ET entre filtres, listes en ET, couleur à deux niveaux, oui / non,
 * Europe ⊃ France, catégorie parente ⊃ sous-catégories. Les mêmes cas sont
 * comparés au moteur réel par `search_filter_parity.spec.ts`.
 */
const keysOf = (fixtures: FilterFixtures, ids: number[]) =>
  Object.entries(fixtures.products)
    .filter(([, id]) => ids.includes(id))
    .map(([key]) => key)

test.group('Filtres du catalogue — sémantique PostgreSQL', (group) => {
  useDatabase(group, { seed: 'full' })

  FILTER_CASES.forEach((entry) => {
    test(`navigation : ${entry.title}`, async ({ assert }) => {
      const fixtures = await createFilterFixtures()
      const catalogue = await app.container.make(ProductCatalogueService)

      const products = await catalogue.matching(
        caseFilters(entry, fixtures),
        Object.values(fixtures.products)
      )

      assert.sameMembers(
        keysOf(
          fixtures,
          products.map((product) => product.id)
        ),
        entry.expected
      )
    })
  })

  test('la liste paginée applique le même filtre que `matching`', async ({ assert }) => {
    const fixtures = await createFilterFixtures()
    const catalogue = await app.container.make(ProductCatalogueService)

    const page = await catalogue.list({
      ...EMPTY_CATALOGUE_FILTERS,
      categoryId: fixtures.categories.parent,
      originZones: ['europe'],
      page: 1,
      perPage: 50,
    })

    assert.sameMembers(
      page.all().map((product) => product.id),
      [fixtures.products.a, fixtures.products.b]
    )
  })

  test('recherche : le rechargement revérifie le même filtre sur la base', async ({ assert }) => {
    const fixtures = await createFilterFixtures()
    const handle = installFakeEngine(true)
    // Index en retard : le moteur rend tous les produits, quel que soit le filtre.
    handle.engine.hits = { ids: Object.values(fixtures.products), total: 4 }

    try {
      const search = await app.container.make(ProductSearchService)
      const page = await search.search({
        ...EMPTY_CATALOGUE_FILTERS,
        search: 'produit',
        attributeValueIds: [fixtures.colors.blue, fixtures.marking.t1],
        page: 1,
        perPage: 50,
      })

      assert.sameMembers(
        page!.all().map((product) => product.id),
        [fixtures.products.a, fixtures.products.b]
      )
      // Le moteur a reçu le filtre résolu : couleur en un groupe, liste en ET.
      const { filter } = handle.engine.requests[0]
      assert.deepEqual(filter.color, { familyIds: [fixtures.colors.blue], shadeIds: [] })
      assert.deepEqual(filter.attributeGroups, [
        { slug: fixtures.marking.slug, mode: 'all', valueIds: [fixtures.marking.t1] },
      ])
    } finally {
      handle.restore()
    }
  })
})
