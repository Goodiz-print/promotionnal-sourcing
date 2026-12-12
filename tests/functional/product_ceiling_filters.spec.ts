import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import Product from '#models/product'
import CatalogueFacetCountService from '#services/catalogue_facet_count_service'
import ProductCatalogueService from '#services/product_catalogue_service'
import ProductSearchService from '#services/product_search_service'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import { CATALOGUE_CEILING_MAX, type ProductDirectoryFilters } from '#shared/types/product'
import { MOQ_FACET_FIELD, PRICE_FACET_FIELD } from '#shared/types/search'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { useDatabase } from '#tests/utils/setup'

const PAGE = { page: 1, perPage: 50 }

async function ids(...slugs: string[]): Promise<number[]> {
  const products = await Product.query().whereIn('slug', slugs)
  return slugs.map((slug) => products.find((product) => product.slug === slug)!.id)
}

async function browse(filters: Partial<ProductDirectoryFilters>): Promise<string[]> {
  const catalogue = await app.container.make(ProductCatalogueService)
  const page = await catalogue.list({ ...EMPTY_CATALOGUE_FILTERS, ...filters, ...PAGE })
  return page.all().map((product) => product.slug)
}

/**
 * Plafonds libres du catalogue (lot 2) : prix du premier palier, MOQ et délai de
 * production, bornes incluses — en navigation PostgreSQL comme en recherche
 * (filtre du moteur puis revérification sur la base). Catalogue de démo : crayons
 * à 0,35 € et 0,60 €, stylos à 0,20 €, sac à 1,50 €, casquette à 3,20 € (seule
 * fiche avec un délai : 21 jours).
 */
test.group('Catalogue — plafonds libres (navigation PostgreSQL)', (group) => {
  useDatabase(group, { seed: 'full' })

  test('priceMax garde les produits dont le prix d’appel ne dépasse pas le plafond', async ({
    assert,
  }) => {
    assert.sameMembers(await browse({ priceMax: 0.35 }), [
      'crayon-hb-bleu',
      'crayon-hb-rouge',
      'stylo-bille-bleu',
      'stylo-bille-noir',
    ])
    assert.sameMembers(await browse({ priceMax: 0.2 }), ['stylo-bille-bleu', 'stylo-bille-noir'])
    assert.deepEqual(await browse({ priceMax: 0.1 }), [])
  })

  test('moqMax garde les produits commandables à cette quantité', async ({ assert }) => {
    assert.sameMembers(await browse({ moqMax: 50 }), [
      'crayon-aquarelle-bleu',
      'sac-coton-bleu',
      'casquette-6-panneaux-marine',
      'trinkflasche-edelstahl',
      'ombrello-pieghevole-nero',
    ])
    assert.deepEqual(await browse({ moqMax: 29 }), [])
  })

  test('leadTimeMax écarte les produits plus lents et ceux sans délai connu', async ({
    assert,
  }) => {
    assert.deepEqual(await browse({ leadTimeMax: 21 }), ['casquette-6-panneaux-marine'])
    assert.deepEqual(await browse({ leadTimeMax: 20 }), [])
  })

  test('les plafonds se combinent en ET entre eux et avec les autres filtres', async ({
    assert,
  }) => {
    assert.deepEqual(await browse({ priceMax: 1.5, moqMax: 50 }), [
      'crayon-aquarelle-bleu',
      'sac-coton-bleu',
    ])
    // Tranche de prix à buckets + plafond libre : les deux s'appliquent.
    assert.deepEqual(await browse({ priceMax: 1.5, moqMax: 30 }), ['sac-coton-bleu'])
  })

  test('la page catalogue lit les plafonds de l’URL et ignore une valeur invalide', async ({
    client,
    assert,
  }) => {
    const response = await client
      .get('/fr/products')
      .qs({ priceMax: '0.2', moqMax: 'beaucoup', leadTimeMax: '-4' })
      .withInertia()

    response.assertStatus(200)
    const { filters, products } = response.inertiaProps
    assert.equal(filters.priceMax, 0.2)
    assert.isNull(filters.moqMax)
    assert.isNull(filters.leadTimeMax)
    assert.sameMembers(
      products.data.map((product: { slug: string }) => product.slug),
      ['stylo-bille-bleu', 'stylo-bille-noir']
    )
  })
})

test.group('Catalogue — plafonds libres (valeurs démesurées)', (group) => {
  useDatabase(group, { seed: 'full' })

  test('un plafond qui déborderait une colonne entière est ignoré, pas une erreur 500', async ({
    client,
    assert,
  }) => {
    const response = await client
      .get('/fr/products')
      .qs({ moqMax: '99999999999', leadTimeMax: '1e300', priceMax: '5000000000' })
      .withInertia()

    response.assertStatus(200)
    const { filters, products } = response.inertiaProps
    assert.isNull(filters.moqMax)
    assert.isNull(filters.leadTimeMax)
    assert.isNull(filters.priceMax)
    assert.lengthOf(products.data, 12)
  })

  test('un identifiant hors des bornes d’une clé primaire est ignoré, pas une erreur 500', async ({
    client,
    assert,
  }) => {
    const response = await client
      .get('/fr/products')
      .qs({
        categoryId: '99999999999',
        certificationIds: ['99999999999'],
        attributeValueIds: '99999999999',
        attributeFlagIds: '99999999999',
      })
      .withInertia()

    response.assertStatus(200)
    const { filters, products, searchChips } = response.inertiaProps
    assert.isNull(filters.categoryId)
    assert.deepEqual(filters.certificationIds, [])
    assert.deepEqual(searchChips, [])
    assert.lengthOf(products.data, 12)
  })

  test('le plus grand plafond accepté passe sans erreur', async ({ client, assert }) => {
    const response = await client
      .get('/fr/products')
      .qs({ moqMax: String(CATALOGUE_CEILING_MAX), leadTimeMax: String(CATALOGUE_CEILING_MAX) })
      .withInertia()

    response.assertStatus(200)
    assert.equal(response.inertiaProps.filters.moqMax, CATALOGUE_CEILING_MAX)
    // Seule la casquette a un délai connu.
    assert.lengthOf(response.inertiaProps.products.data, 1)
  })
})

test.group('Catalogue — plafonds libres (recherche)', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  const searched = (filters: Partial<ProductDirectoryFilters>) => ({
    ...EMPTY_CATALOGUE_FILTERS,
    search: 'crayon',
    ...filters,
    ...PAGE,
  })

  test('les plafonds sont transmis au moteur', async ({ assert }) => {
    const search = await app.container.make(ProductSearchService)

    await search.search(searched({ priceMax: 2, moqMax: 100, leadTimeMax: 14 }))

    const { filter } = handle.engine.requests[0]
    assert.equal(filter.priceMax, 2)
    assert.equal(filter.moqMax, 100)
    assert.equal(filter.leadTimeMax, 14)
  })

  test('PostgreSQL revérifie les plafonds sur les produits rendus par le moteur', async ({
    assert,
  }) => {
    // Index en retard : le moteur rend un sac à 1,50 € pour un plafond à 0,50 €.
    handle.engine.hits = { ids: await ids('sac-coton-bleu', 'crayon-hb-bleu'), total: 2 }
    const search = await app.container.make(ProductSearchService)

    const page = await search.search(searched({ priceMax: 0.5 }))

    assert.deepEqual(
      page!.all().map((product) => product.slug),
      ['crayon-hb-bleu']
    )
  })

  test('les compteurs sont cadrés par les plafonds, sauf celui de la facette comptée', async ({
    assert,
  }) => {
    const facets = await app.container.make(CatalogueFacetCountService)

    await facets.forCatalogue({ ...EMPTY_CATALOGUE_FILTERS, search: 'crayon', priceMax: 2 })

    const requestOf = (field: string) =>
      handle.engine.facetRequests.find((request) => request.facets.includes(field))!
    // Quantité minimum : comptée sous le plafond de prix.
    assert.equal(requestOf(MOQ_FACET_FIELD).filter?.priceMax, 2)
    assert.isNull(requestOf(MOQ_FACET_FIELD).filter?.moqMax)
    // Prix : compté sans son propre plafond, ses tranches gardent un compteur.
    assert.isNull(requestOf(PRICE_FACET_FIELD).filter?.priceMax)
  })
})
