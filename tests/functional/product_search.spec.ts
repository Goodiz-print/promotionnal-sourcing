import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import searchConfig from '#config/search'
import AttributeValue from '#models/attribute_value'
import Category from '#models/category'
import Product from '#models/product'
import Supplier from '#models/supplier'
import { UserFactory } from '#database/factories/user_factory'
import { MarkingTechniqueFactory } from '#database/factories/marking_technique_factory'
import { ProductMarkingPositionFactory } from '#database/factories/product_marking_position_factory'
import { ProductMarkingPositionTechniqueFactory } from '#database/factories/product_marking_position_technique_factory'
import ModerationService from '#services/moderation_service'
import ProductSearchService from '#services/product_search_service'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { useDatabase } from '#tests/utils/setup'

/**
 * Recherche des produits par le moteur (#112) : mots-clés + vecteur de la
 * requête, puis rechargement depuis PostgreSQL. Le moteur est un double qui
 * répond ce qu'on lui dit : on vérifie ce que l'application lui demande et ce
 * qu'elle fait de la réponse.
 */
const OPTIONS = {
  search: 'crayon',
  categoryId: null,
  madeInEurope: false,
  attributeValueIds: [],
  certificationIds: [],
  markingTechniqueIds: [],
  supplierIds: [],
  originZones: [],
  stockStatuses: [],
  priceBuckets: [],
  moqBuckets: [],
  attributeRanges: [],
  newOnly: false,
  ecoOnly: false,
  priceMax: null,
  moqMax: null,
  leadTimeMax: null,
  imageSearchId: null,
  expandedFrom: null,
  page: 1,
  perPage: 12,
}

async function ids(...slugs: string[]): Promise<number[]> {
  const products = await Product.query().whereIn('slug', slugs)
  return slugs.map((slug) => products.find((product) => product.slug === slug)!.id)
}

test.group('Recherche — rechargement depuis PostgreSQL', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  async function service() {
    return app.container.make(ProductSearchService)
  }

  test('les produits sont rendus dans l’ordre du moteur, avec son total', async ({ assert }) => {
    handle.engine.hits = {
      ids: await ids('crayon-hb-rouge', 'crayon-hb-bleu', 'crayon-aquarelle-bleu'),
      total: 3,
    }

    const search = await service()
    const page = await search.search(OPTIONS)

    assert.deepEqual(
      page!.all().map((product) => product.slug),
      ['crayon-hb-rouge', 'crayon-hb-bleu', 'crayon-aquarelle-bleu']
    )
    assert.equal(page!.total, 3)
    assert.equal(page!.currentPage, 1)
    assert.isAbove(page!.all()[0].translations.length, 0)
  })

  test('la requête transmet mots-clés, filtres, page et ratio au moteur', async ({ assert }) => {
    const crayon = await Category.findByOrFail('slug', 'crayon')
    const blue = await AttributeValue.findByOrFail('slug', 'blue')
    handle.engine.hits = { ids: [], total: 0 }

    const search = await service()
    await search.search({
      ...OPTIONS,
      search: '  crayon  ',
      categoryId: crayon.id,
      madeInEurope: true,
      attributeValueIds: [blue.id],
      page: 2,
      perPage: 5,
    })

    assert.lengthOf(handle.engine.requests, 1)
    assert.deepEqual(handle.engine.requests[0], {
      query: 'crayon',
      // Embedder coupé en test : mots-clés seuls.
      semanticRatio: 0,
      rankingScoreThreshold: searchConfig.rankingScoreThreshold,
      filter: {
        categoryId: crayon.id,
        madeInEurope: true,
        attributeValueIds: [blue.id],
        certificationIds: [],
        markingTechniqueIds: [],
        supplierIds: [],
        originZones: [],
        stockStatuses: [],
        priceRanges: [],
        moqRanges: [],
        attributeRanges: [],
        releasedAfter: null,
        isEco: false,
        priceMax: null,
        moqMax: null,
        leadTimeMax: null,
      },
      page: 2,
      perPage: 5,
      sort: 'relevance',
    })
  })

  test('le tri demandé est transmis au moteur', async ({ assert }) => {
    const search = await service()

    await search.search({ ...OPTIONS, sort: 'price_asc' })

    assert.equal(handle.engine.requests[0].sort, 'price_asc')
  })

  test('techniques de marquage : filtre du moteur, puis revérifié sur la base', async ({
    assert,
  }) => {
    const [marked, plain] = await ids('crayon-hb-rouge', 'crayon-hb-bleu')
    const technique = await MarkingTechniqueFactory.create()
    const position = await ProductMarkingPositionFactory.merge({ productId: marked }).create()
    await ProductMarkingPositionTechniqueFactory.merge({
      markingPositionId: position.id,
      markingTechniqueId: technique.id,
    }).create()
    // Le moteur renvoie aussi un produit qui ne propose pas (ou plus) la technique.
    handle.engine.hits = { ids: [marked, plain], total: 2 }

    const search = await service()
    const page = await search.search({ ...OPTIONS, markingTechniqueIds: [technique.id] })

    assert.deepEqual(handle.engine.requests[0].filter.markingTechniqueIds, [technique.id])
    assert.deepEqual(
      page!.all().map((product) => product.id),
      [marked]
    )
  })

  test('fournisseurs : transmis au moteur, puis revérifiés en base', async ({ assert }) => {
    const [mine, other] = await ids('crayon-hb-rouge', 'crayon-hb-bleu')
    const { supplierId } = await Product.findOrFail(mine)
    const elsewhere = await Supplier.query().whereNot('id', supplierId).firstOrFail()
    await Product.query().where('id', other).update({ supplierId: elsewhere.id })
    // Index en retard : le moteur renvoie aussi un produit passé chez un autre fournisseur.
    handle.engine.hits = { ids: [mine, other], total: 2 }

    const search = await service()
    const page = await search.search({ ...OPTIONS, supplierIds: [supplierId] })

    assert.deepEqual(handle.engine.requests[0].filter.supplierIds, [supplierId])
    assert.deepEqual(
      page!.all().map((product) => product.id),
      [mine]
    )
  })

  test('aperçu : même classement que le catalogue, sans filtre, limité', async ({ assert }) => {
    handle.engine.hits = {
      ids: await ids('crayon-hb-rouge', 'crayon-hb-bleu'),
      total: 9,
    }

    const search = await service()
    const preview = await search.preview('  crayon ', 6)

    assert.deepEqual(handle.engine.requests[0], {
      query: 'crayon',
      semanticRatio: 0,
      rankingScoreThreshold: searchConfig.rankingScoreThreshold,
      filter: {},
      page: 1,
      perPage: 6,
    })
    assert.deepEqual(
      preview!.products.map((product) => product.slug),
      ['crayon-hb-rouge', 'crayon-hb-bleu']
    )
    assert.equal(preview!.total, 9)
    assert.isAbove(preview!.products[0].translations.length, 0)
  })

  test('aperçu : hybride quand l’embedder est actif', async ({ assert }) => {
    searchConfig.embedder.enabled = true
    const search = await service()

    await search.preview('gourde', 6)

    assert.equal(handle.engine.requests[0].semanticRatio, searchConfig.semanticRatio)
  })

  test('aperçu : terme vide ou moteur injoignable → null', async ({ assert }) => {
    const search = await service()
    assert.isNull(await search.preview('   ', 6))
    assert.lengthOf(handle.engine.requests, 0)

    handle.engine.hits = new Error('connect ECONNREFUSED')
    assert.isNull(await search.preview('crayon', 6))
  })

  test('un produit devenu invisible depuis la dernière synchronisation est écarté', async ({
    assert,
  }) => {
    const reviewer = await UserFactory.apply('platformAdmin').create()
    const [rejected, visible] = await ids('crayon-hb-rouge', 'crayon-hb-bleu')
    const moderation = await app.container.make(ModerationService)
    await moderation.decide({
      targetType: 'product',
      targetId: rejected,
      status: 'rejected',
      decidedBy: reviewer,
    })
    handle.engine.hits = { ids: [rejected, visible], total: 2 }

    const search = await service()
    const page = await search.search(OPTIONS)

    assert.deepEqual(
      page!.all().map((product) => product.id),
      [visible]
    )
  })

  test('la base revérifie les facettes demandées sur les produits retournés', async ({
    assert,
  }) => {
    const blue = await AttributeValue.findByOrFail('slug', 'blue')
    // Le moteur se trompe (index en retard) : il renvoie un crayon rouge.
    handle.engine.hits = {
      ids: await ids('crayon-hb-rouge', 'crayon-hb-bleu'),
      total: 2,
    }

    const search = await service()
    const page = await search.search({ ...OPTIONS, attributeValueIds: [blue.id] })

    assert.deepEqual(
      page!.all().map((product) => product.slug),
      ['crayon-hb-bleu']
    )
  })

  test('sans terme, ou moteur inerte, la recherche n’est pas disponible (repli)', async ({
    assert,
  }) => {
    const search = await service()

    assert.isNull(await search.search({ ...OPTIONS, search: null }))
    assert.isNull(await search.search({ ...OPTIONS, search: '   ' }))
    assert.lengthOf(handle.engine.requests, 0)

    handle.engine.enabled = false
    assert.isNull(await search.search(OPTIONS))
    assert.isNull(await search.lookup('crayon', 8))
    assert.lengthOf(handle.engine.requests, 0)
  })

  test('un moteur injoignable donne le repli, pas une erreur', async ({ assert }) => {
    handle.engine.hits = new Error('connect ECONNREFUSED')
    const search = await service()

    assert.isNull(await search.search(OPTIONS))
    assert.isNull(await search.lookup('crayon', 8))
  })

  test('le sélecteur de demande cherche par mots-clés seuls et charge le fournisseur', async ({
    assert,
  }) => {
    handle.engine.hits = { ids: await ids('stylo-bille-bleu'), total: 1 }

    const search = await service()
    const products = await search.lookup('stylo', 8)

    assert.lengthOf(products!, 1)
    assert.equal(products![0].slug, 'stylo-bille-bleu')
    assert.isDefined(products![0].supplier.organization)
    assert.deepInclude(handle.engine.requests[0], {
      query: 'stylo',
      semanticRatio: 0,
      perPage: 8,
    })
  })
})

test.group('Recherche — sémantique (embedder de Meilisearch)', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  const previous = { enabled: searchConfig.embedder.enabled, ratio: searchConfig.semanticRatio }

  group.each.setup(() => {
    handle = installFakeEngine()
    return () => {
      handle.restore()
      searchConfig.embedder.enabled = previous.enabled
      searchConfig.semanticRatio = previous.ratio
    }
  })

  async function service() {
    return app.container.make(ProductSearchService)
  }

  test('embedder actif : la requête demande le ratio sémantique configuré', async ({ assert }) => {
    searchConfig.embedder.enabled = true
    searchConfig.semanticRatio = 0.7
    const search = await service()

    await search.search(OPTIONS)

    assert.equal(handle.engine.requests[0].semanticRatio, 0.7)
  })

  test('embedder coupé : mots-clés seuls, quel que soit le ratio configuré', async ({ assert }) => {
    searchConfig.embedder.enabled = false
    searchConfig.semanticRatio = 0.7
    const search = await service()

    await search.search(OPTIONS)

    assert.equal(handle.engine.requests[0].semanticRatio, 0)
  })

  test('une API d’embeddings en panne rejoue la requête par mots-clés seuls', async ({
    assert,
  }) => {
    searchConfig.embedder.enabled = true
    handle.engine.failSemantic = true
    handle.engine.hits = { ids: await ids('crayon-hb-bleu'), total: 1 }
    const search = await service()

    const page = await search.search(OPTIONS)

    assert.deepEqual(
      handle.engine.requests.map((request) => request.semanticRatio),
      [searchConfig.semanticRatio, 0]
    )
    assert.lengthOf(page!.all(), 1)
  })

  test('le sélecteur de demande reste par mots-clés seuls, embedder actif', async ({ assert }) => {
    searchConfig.embedder.enabled = true
    const search = await service()

    await search.lookup('crayon', 8)

    assert.equal(handle.engine.requests[0].semanticRatio, 0)
  })
})

test.group('Recherche — écrans', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  test('le catalogue public affiche les résultats du moteur', async ({ client, assert }) => {
    handle.engine.hits = {
      ids: await ids('sac-coton-bleu', 'crayon-hb-bleu'),
      total: 2,
    }

    const response = await client.get('/fr/products').qs({ search: 'cadeau' }).withInertia()

    response.assertStatus(200)
    assert.deepEqual(
      response.inertiaProps.products.data.map((product: { slug: string }) => product.slug),
      ['sac-coton-bleu', 'crayon-hb-bleu']
    )
    assert.equal(response.inertiaProps.products.meta.total, 2)
  })

  test('sans terme, le catalogue reste servi par PostgreSQL', async ({ client, assert }) => {
    const response = await client.get('/fr/products').withInertia()

    assert.lengthOf(response.inertiaProps.products.data, 12)
    assert.lengthOf(handle.engine.requests, 0)
  })

  test('le tri demandé est appliqué à la recherche et renvoyé à la page', async ({
    client,
    assert,
  }) => {
    const response = await client
      .get('/fr/products')
      .qs({ search: 'crayon', sort: 'newest' })
      .withInertia()

    assert.equal(handle.engine.requests[0].sort, 'newest')
    assert.equal(response.inertiaProps.sort, 'newest')
  })

  test('un tri inconnu retombe sur la pertinence, sans erreur', async ({ client, assert }) => {
    const response = await client
      .get('/fr/products')
      .qs({ search: 'crayon', sort: 'n-importe-quoi', page: 'abc', categoryId: 'x' })
      .withInertia()

    response.assertStatus(200)
    assert.equal(response.inertiaProps.sort, 'relevance')
    assert.equal(handle.engine.requests[0].sort, 'relevance')
    assert.equal(handle.engine.requests[0].page, 1)
  })

  test('sans terme, le tri « nouveautés » ordonne la navigation PostgreSQL', async ({
    client,
    assert,
  }) => {
    const [older, newer] = await ids('crayon-hb-rouge', 'crayon-hb-bleu')
    await db.from('products').update({ released_at: null })
    await db.from('products').where('id', older).update({ released_at: '2026-01-10' })
    await db.from('products').where('id', newer).update({ released_at: '2026-06-20' })

    const response = await client.get('/fr/products').qs({ sort: 'newest' }).withInertia()

    const slugs = response.inertiaProps.products.data.map(
      (product: { slug: string }) => product.slug
    )
    assert.deepEqual(slugs.slice(0, 2), ['crayon-hb-bleu', 'crayon-hb-rouge'])
    assert.lengthOf(handle.engine.requests, 0)
  })

  test('sans terme, le tri « quantité minimum » place les valeurs absentes en fin', async ({
    client,
    assert,
  }) => {
    const [large, small] = await ids('crayon-hb-rouge', 'crayon-hb-bleu')
    await db.from('products').update({ min_quantity: null })
    await db.from('products').where('id', large).update({ min_quantity: 500 })
    await db.from('products').where('id', small).update({ min_quantity: 50 })

    const response = await client.get('/fr/products').qs({ sort: 'moq_asc' }).withInertia()

    const slugs = response.inertiaProps.products.data.map(
      (product: { slug: string }) => product.slug
    )
    assert.deepEqual(slugs.slice(0, 2), ['crayon-hb-bleu', 'crayon-hb-rouge'])
  })

  test('sans terme, le filtre techniques de marquage exige toutes les techniques', async ({
    client,
    assert,
  }) => {
    const [both, one] = await ids('crayon-hb-rouge', 'crayon-hb-bleu')
    const [laser, embroidery] = await MarkingTechniqueFactory.createMany(2)
    const offer = async (productId: number, techniqueIds: number[]) => {
      const position = await ProductMarkingPositionFactory.merge({ productId }).create()
      await Promise.all(
        techniqueIds.map((markingTechniqueId) =>
          ProductMarkingPositionTechniqueFactory.merge({
            markingPositionId: position.id,
            markingTechniqueId,
          }).create()
        )
      )
    }
    await offer(both, [laser.id, embroidery.id])
    await offer(one, [laser.id])

    const response = await client
      .get('/fr/products')
      .qs({ markingTechniqueIds: [laser.id, embroidery.id] })
      .withInertia()

    assert.deepEqual(
      response.inertiaProps.products.data.map((product: { id: number }) => product.id),
      [both]
    )
    assert.deepEqual(response.inertiaProps.filters.markingTechniqueIds, [laser.id, embroidery.id])
  })

  test('sans terme, le filtre fournisseur garde les produits des fiches cochées (OU)', async ({
    client,
    assert,
  }) => {
    const [euro, nordic, iberia] = await Promise.all(
      ['eurogoods', 'nordic-promo', 'iberia-gifts'].map((slug) =>
        Supplier.findByOrFail('slug', slug)
      )
    )

    const response = await client
      .get('/fr/products')
      .qs({ supplierIds: [euro.id, nordic.id, 'abc'] })
      .withInertia()

    const { products, filters, searchChips, supplierFacet } = response.inertiaProps
    const expected = await Product.query()
      .whereIn('supplierId', [euro.id, nordic.id])
      .where('isActive', true)
    assert.isAbove(expected.length, 0)
    assert.equal(products.meta.total, expected.length)
    const iberiaProducts = await Product.query().where('supplierId', iberia.id)
    const iberiaIds = iberiaProducts.map(({ id }) => id)
    assert.notIncludeMembers(
      products.data.map((product: { id: number }) => product.id),
      iberiaIds
    )
    // Valeur illisible ignorée ; pastilles libellées ; facette livrée à la page.
    assert.deepEqual(filters.supplierIds, [euro.id, nordic.id])
    assert.deepEqual(
      searchChips.map((chip: { kind: string; label: string }) => [chip.kind, chip.label]),
      [
        ['supplier', 'EuroGoods'],
        ['supplier', 'Nordic Promo'],
      ]
    )
    assert.isArray(supplierFacet.suppliers)
  })

  test('un fournisseur inconnu ne provoque pas d’erreur : aucun produit', async ({
    client,
    assert,
  }) => {
    const response = await client
      .get('/fr/products')
      .qs({ supplierIds: [999999] })
      .withInertia()

    response.assertStatus(200)
    assert.equal(response.inertiaProps.products.meta.total, 0)
  })

  test('moteur injoignable : la page le dit au lieu d’afficher « aucun résultat »', async ({
    client,
    assert,
  }) => {
    handle.engine.hits = new Error('connect ECONNREFUSED')

    const response = await client.get('/fr/products').qs({ search: 'aquarelle' }).withInertia()

    response.assertStatus(200)
    assert.isTrue(response.inertiaProps.searchUnavailable)
    assert.lengthOf(response.inertiaProps.products.data, 0)
  })
})
