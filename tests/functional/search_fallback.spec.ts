import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import searchConfig from '#config/search'
import Category from '#models/category'
import Product from '#models/product'
import ProductSearchService from '#services/product_search_service'
import SearchFallbackService from '#services/search/search_fallback_service'
import SearchReferenceService from '#services/search/search_reference_service'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'
import { NO_SEARCH_FALLBACK, SEARCH_NEARBY_LIMIT } from '#shared/types/search_fallback'
import type { ProductSearchRequest, ProductSearchSort } from '#shared/types/search'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { useDatabase } from '#tests/utils/setup'

async function ids(...slugs: string[]): Promise<number[]> {
  const products = await Product.query().whereIn('slug', slugs)
  return slugs.map((slug) => products.find((product) => product.slug === slug)!.id)
}

async function categoryId(slug: string): Promise<number> {
  const category = await Category.findByOrFail('slug', slug)
  return category.id
}

const filtersWith = (filters: Partial<ProductDirectoryFilters>): ProductDirectoryFilters => ({
  ...EMPTY_CATALOGUE_FILTERS,
  search: 'crayon',
  ...filters,
})

/** Le moteur ne trouve rien tant que le plafond de prix est posé. */
const blockedByPrice = (found: number[]) => (request: ProductSearchRequest) =>
  request.filter.priceMax ? { ids: [], total: 0 } : { ids: found, total: found.length }

/**
 * Zéro ou peu de résultats (lot 2) : filtres à relâcher, produits proches et
 * catégories suggérées. Moteur factice : on vérifie ce que l'application lui
 * demande et ce qu'elle fait des réponses.
 */
test.group('Recherche — zéro résultat (ProductSearchService)', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  const service = () => app.container.make(ProductSearchService)
  const chipsOf = async (filters: ProductDirectoryFilters) => {
    const reference = await app.container.make(SearchReferenceService)
    return reference.chips(filters, 'fr')
  }

  test('relaxations compte chaque variante et ne garde que celles qui trouvent', async ({
    assert,
  }) => {
    const filters = filtersWith({ priceMax: 0.1, ecoOnly: true, originZones: ['france'] })
    // Sans le plafond de prix : 4 produits. Sans aucun filtre : 9. Le reste : rien.
    handle.engine.respond = ({ filter }) => {
      if (!filter.priceMax && !filter.isEco) return { ids: [], total: 9 }
      return { ids: [], total: filter.priceMax ? 0 : 4 }
    }
    const search = await service()

    const relaxations = await search.relaxations(filters, await chipsOf(filters))

    assert.deepEqual(
      relaxations.map(({ chip, count }) => [chip?.kind ?? null, count]),
      [
        [null, 9],
        ['priceMax', 4],
      ]
    )
    // Une variante par pastille (prix, provenance, éco) + « sans aucun filtre ».
    assert.lengthOf(handle.engine.requests, 4)
    assert.isTrue(
      handle.engine.requests.every(
        (request) =>
          request.query === 'crayon' &&
          request.perPage === 1 &&
          request.rankingScoreThreshold === searchConfig.rankingScoreThreshold
      )
    )
  })

  test('relaxations compte par mots-clés seuls, même quand la recherche est hybride', async ({
    assert,
    cleanup,
  }) => {
    const embedder = searchConfig.embedder.enabled
    cleanup(() => void (searchConfig.embedder.enabled = embedder))
    searchConfig.embedder.enabled = true
    const filters = filtersWith({ priceMax: 0.1, ecoOnly: true })
    const search = await service()

    await search.relaxations(filters, await chipsOf(filters))

    // Aucune vectorisation de la requête pour de simples comptages.
    assert.lengthOf(handle.engine.requests, 3)
    assert.isTrue(handle.engine.requests.every((request) => request.semanticRatio === 0))
  })

  test('relaxations : rien à relâcher sans filtre, sans terme ou sans moteur', async ({
    assert,
  }) => {
    const search = await service()

    assert.deepEqual(await search.relaxations(filtersWith({}), []), [])
    assert.deepEqual(await search.relaxations(filtersWith({ search: null, ecoOnly: true }), []), [])
    assert.lengthOf(handle.engine.requests, 0)

    handle.engine.hits = new Error('engine down')
    const filters = filtersWith({ priceMax: 0.1 })
    assert.deepEqual(await search.relaxations(filters, await chipsOf(filters)), [])
  })

  test('nearby rejoue la requête sans le seuil de pertinence du catalogue', async ({ assert }) => {
    const found = await ids('crayon-hb-bleu', 'crayon-hb-rouge', 'crayon-aquarelle-bleu')
    handle.engine.hits = { ids: found, total: 3 }
    const search = await service()

    const nearby = await search.nearby(filtersWith({ ecoOnly: false }), 2, [found[0]])

    assert.deepEqual(
      nearby.map((product) => product.slug),
      ['crayon-hb-rouge', 'crayon-aquarelle-bleu']
    )
    const [request] = handle.engine.requests
    assert.equal(request.rankingScoreThreshold, searchConfig.nearbyScoreThreshold)
    assert.equal(request.rankingScoreThreshold, 0)
    assert.notEqual(request.rankingScoreThreshold, searchConfig.rankingScoreThreshold)
    // Assez de résultats demandés pour compenser les produits déjà affichés.
    assert.equal(request.perPage, 3)
    assert.equal(request.page, 1)
  })

  test('nearby garde les filtres, borne la liste et écarte les produits invisibles', async ({
    assert,
  }) => {
    const [bleu, rouge, sac] = await ids('crayon-hb-bleu', 'crayon-hb-rouge', 'sac-coton-bleu')
    // Par le modèle : la visibilité publique stockée suit (#337).
    const retired = await Product.findOrFail(rouge)
    await retired.merge({ isActive: false }).save()
    handle.engine.hits = { ids: [bleu, rouge, sac], total: 3 }
    const search = await service()

    const nearby = await search.nearby(filtersWith({ priceMax: 0.5 }), 6)

    // Le produit retiré disparaît ; le sac à 1,50 € ne passe pas la revérification du plafond.
    assert.deepEqual(
      nearby.map((product) => product.slug),
      ['crayon-hb-bleu']
    )
    assert.equal(handle.engine.requests[0].filter.priceMax, 0.5)
  })

  test('nearby : liste vide sans terme ou quand le moteur ne répond pas', async ({ assert }) => {
    const search = await service()
    assert.deepEqual(await search.nearby(filtersWith({ search: null }), 6), [])

    handle.engine.hits = new Error('engine down')
    assert.deepEqual(await search.nearby(filtersWith({}), 6), [])
  })

  test('categoryDistribution demande la distribution des catégories sans filtre', async ({
    assert,
  }) => {
    handle.engine.distribution = { categoryId: { '7': 3, '12': 40, '2': 11 } }
    const search = await service()

    const counts = await search.categoryDistribution(' crayon ', 2)

    assert.deepEqual(counts, [
      { categoryId: 12, count: 40 },
      { categoryId: 2, count: 11 },
    ])
    // Même classement que le catalogue : le compteur annoncé est celui de la recherche.
    assert.deepEqual(handle.engine.facetRequests, [
      {
        query: 'crayon',
        filter: {},
        facets: ['categoryId'],
        semanticRatio: 0,
        rankingScoreThreshold: searchConfig.rankingScoreThreshold,
      },
    ])
  })

  test('categoryDistribution : sémantique en panne, la distribution est rejouée par mots-clés', async ({
    assert,
    cleanup,
  }) => {
    const embedder = searchConfig.embedder.enabled
    cleanup(() => void (searchConfig.embedder.enabled = embedder))
    searchConfig.embedder.enabled = true
    handle.engine.failSemantic = true
    handle.engine.distribution = { categoryId: { '12': 40 } }
    const search = await service()

    const counts = await search.categoryDistribution('crayon', 4)

    assert.deepEqual(counts, [{ categoryId: 12, count: 40 }])
    assert.deepEqual(
      handle.engine.facetRequests.map((request) => request.semanticRatio),
      [searchConfig.semanticRatio, 0]
    )
  })

  test('categoryDistribution : liste vide si le moteur ne répond pas ou est inerte', async ({
    assert,
  }) => {
    handle.engine.distribution = new Error('engine down')
    const search = await service()
    assert.deepEqual(await search.categoryDistribution('crayon', 4), [])

    handle.engine.enabled = false
    assert.deepEqual(await search.categoryDistribution('crayon', 4), [])
  })
})

test.group('Recherche — zéro résultat (SearchFallbackService)', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  async function fallbackFor(
    filters: ProductDirectoryFilters,
    result: {
      total: number
      page?: number
      shownIds?: number[]
      sort?: ProductSearchSort
      unavailable?: boolean
    }
  ) {
    const reference = await app.container.make(SearchReferenceService)
    const fallback = await app.container.make(SearchFallbackService)
    return fallback.forCatalogue({
      filters,
      chips: await reference.chips(filters, 'fr'),
      sort: result.sort ?? 'relevance',
      page: result.page ?? 1,
      total: result.total,
      unavailable: result.unavailable ?? false,
      shownIds: result.shownIds ?? [],
      locale: 'fr',
    })
  }

  test('zéro résultat : filtres à relâcher, produits proches et catégories nommées', async ({
    assert,
  }) => {
    const found = await ids('crayon-hb-bleu', 'crayon-hb-rouge')
    const [crayon, stylo] = await Promise.all([categoryId('crayon'), categoryId('stylo')])
    handle.engine.respond = blockedByPrice(found)
    handle.engine.distribution = { categoryId: { [crayon]: 3, [stylo]: 1, 999999: 8 } }

    const fallback = await fallbackFor(filtersWith({ priceMax: 0.1 }), { total: 0 })

    assert.lengthOf(fallback.relaxations, 1)
    assert.equal(fallback.relaxations[0].chip!.kind, 'priceMax')
    assert.equal(fallback.relaxations[0].chip!.amount, 0.1)
    assert.equal(fallback.relaxations[0].count, 2)
    // Le plafond reste posé pour les produits proches : le moteur n'en trouve pas.
    assert.deepEqual(fallback.nearby, [])
    // Catégories nommées dans la langue ; un identifiant inconnu du référentiel est écarté.
    assert.deepEqual(
      fallback.categories.map((category) => [category.id, category.count]),
      [
        [crayon, 3],
        [stylo, 1],
      ]
    )
    assert.isTrue(fallback.categories.every((category) => category.name.length > 0))
  })

  test('zéro résultat sous le seuil : les produits proches sont transformés pour la grille', async ({
    assert,
  }) => {
    const found = await ids('crayon-hb-bleu', 'crayon-hb-rouge')
    // Le seuil de pertinence a tout écarté ; sans seuil, deux produits remontent.
    handle.engine.respond = (request) =>
      request.rankingScoreThreshold ? { ids: [], total: 0 } : { ids: found, total: 2 }

    const fallback = await fallbackFor(filtersWith({}), { total: 0 })

    assert.deepEqual(fallback.relaxations, [])
    assert.deepEqual(
      fallback.nearby.map((product) => product.slug),
      ['crayon-hb-bleu', 'crayon-hb-rouge']
    )
    assert.isString(fallback.nearby[0].name)
    assert.equal(handle.engine.requests[0].perPage, SEARCH_NEARBY_LIMIT)
  })

  test('la catégorie déjà sélectionnée n’est pas suggérée', async ({ assert }) => {
    const [crayon, stylo] = await Promise.all([categoryId('crayon'), categoryId('stylo')])
    handle.engine.distribution = { categoryId: { [crayon]: 3, [stylo]: 1 } }

    const fallback = await fallbackFor(filtersWith({ categoryId: crayon }), { total: 0 })

    assert.deepEqual(
      fallback.categories.map((category) => category.id),
      [stylo]
    )
  })

  test('peu de résultats : seulement des produits proches, sans ceux déjà affichés', async ({
    assert,
  }) => {
    const [bleu, rouge] = await ids('crayon-hb-bleu', 'crayon-hb-rouge')
    handle.engine.hits = { ids: [bleu, rouge], total: 2 }

    const fallback = await fallbackFor(filtersWith({ priceMax: 0.1 }), {
      total: 1,
      shownIds: [bleu],
    })

    assert.deepEqual(fallback.relaxations, [])
    assert.deepEqual(fallback.categories, [])
    // Le plafond reste appliqué : aucun crayon à 0,10 €, la base écarte ceux du moteur.
    assert.deepEqual(fallback.nearby, [])
    assert.lengthOf(handle.engine.requests, 1)
    assert.lengthOf(handle.engine.facetRequests, 0)
  })

  test('tri explicite : pas de produits proches (aucun seuil n’a été appliqué)', async ({
    assert,
  }) => {
    handle.engine.hits = { ids: await ids('crayon-hb-bleu'), total: 1 }

    const fallback = await fallbackFor(filtersWith({}), { total: 1, sort: 'price_asc' })

    assert.deepEqual(fallback.nearby, [])
    assert.lengthOf(handle.engine.requests, 0)
  })

  test('assez de résultats, page suivante, navigation sans terme : aucune piste, aucun appel', async ({
    assert,
  }) => {
    assert.strictEqual(await fallbackFor(filtersWith({}), { total: 12 }), NO_SEARCH_FALLBACK)
    assert.strictEqual(
      await fallbackFor(filtersWith({}), { total: 0, page: 2 }),
      NO_SEARCH_FALLBACK
    )
    assert.strictEqual(
      await fallbackFor(filtersWith({ search: null, ecoOnly: true }), { total: 0 }),
      NO_SEARCH_FALLBACK
    )
    assert.lengthOf(handle.engine.requests, 0)
    assert.lengthOf(handle.engine.facetRequests, 0)
  })

  test('recherche qui vient d’échouer : aucune piste, aucun appel de plus au moteur', async ({
    assert,
  }) => {
    handle.engine.hits = new Error('engine down')

    const fallback = await fallbackFor(filtersWith({ priceMax: 0.1, ecoOnly: true }), {
      total: 0,
      unavailable: true,
    })

    assert.strictEqual(fallback, NO_SEARCH_FALLBACK)
    assert.lengthOf(handle.engine.requests, 0)
    assert.lengthOf(handle.engine.facetRequests, 0)
  })

  test('moteur inerte : aucune piste', async ({ assert }) => {
    handle.engine.enabled = false
    assert.strictEqual(await fallbackFor(filtersWith({}), { total: 0 }), NO_SEARCH_FALLBACK)
  })
})

test.group('Recherche — zéro résultat (page catalogue)', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  test('la page reçoit les pastilles et les pistes d’une recherche sans résultat', async ({
    client,
    assert,
  }) => {
    handle.engine.respond = blockedByPrice(await ids('crayon-hb-bleu', 'crayon-hb-rouge'))

    const response = await client
      .get('/fr/products')
      .qs({ search: 'crayon', priceMax: '0.1' })
      .withInertia()

    response.assertStatus(200)
    const { products, searchChips, searchFallback } = response.inertiaProps
    assert.equal(products.meta.total, 0)
    assert.deepEqual(
      searchChips.map((chip: { kind: string; amount: number }) => [chip.kind, chip.amount]),
      [['priceMax', 0.1]]
    )
    assert.deepEqual(
      searchFallback.relaxations.map((relaxation: { chip: { kind: string }; count: number }) => [
        relaxation.chip.kind,
        relaxation.count,
      ]),
      [['priceMax', 2]]
    )
  })

  test('moteur injoignable : la page ne lui demande que la recherche, pas les pistes', async ({
    client,
    assert,
  }) => {
    handle.engine.hits = new Error('engine down')

    const response = await client
      .get('/fr/products')
      .qs({ search: 'crayon', priceMax: '0.1', ecoOnly: 'true' })
      .withInertia()

    response.assertStatus(200)
    assert.isTrue(response.inertiaProps.searchUnavailable)
    assert.deepEqual(response.inertiaProps.searchFallback, NO_SEARCH_FALLBACK)
    // La recherche de la page (et celle des produits sponsorisés) : aucun comptage de variante.
    assert.isTrue(handle.engine.requests.every((request) => request.perPage !== 1))
    // Les compteurs de la barre comptent `categoryId` parmi d'autres champs ; la
    // piste « catégories proches », elle, ne demande que ce champ.
    assert.isFalse(
      handle.engine.facetRequests.some((request) => request.facets.join() === 'categoryId')
    )
  })

  test('une recherche fournie n’envoie aucune piste', async ({ client, assert }) => {
    const found = await ids(
      'crayon-hb-bleu',
      'crayon-hb-rouge',
      'crayon-aquarelle-bleu',
      'stylo-bille-bleu'
    )
    handle.engine.hits = { ids: found, total: 4 }

    const response = await client.get('/fr/products').qs({ search: 'crayon' }).withInertia()

    assert.deepEqual(response.inertiaProps.searchFallback, NO_SEARCH_FALLBACK)
    assert.deepEqual(response.inertiaProps.searchChips, [])
  })

  test('navigation sans terme : pastilles des filtres, aucune piste', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/fr/products').qs({ ecoOnly: 'true' }).withInertia()

    assert.deepEqual(
      response.inertiaProps.searchChips.map((chip: { kind: string }) => chip.kind),
      ['eco']
    )
    assert.deepEqual(response.inertiaProps.searchFallback, NO_SEARCH_FALLBACK)
  })
})
