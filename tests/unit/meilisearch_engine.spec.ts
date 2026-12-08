import { test } from '@japa/runner'
import searchConfig from '#config/search'
import MeilisearchEngine, {
  buildEmbedders,
  buildHybridOptions,
  withRemovedEmbedders,
  buildProductFilter,
  buildSearchFilter,
  supplierClauses,
  ceilingClauses,
  buildProductSort,
  productIndexSettings,
} from '#services/search/meilisearch_engine'
import { SearchTaskFailedException } from '#exceptions/search_errors'
import { SEARCH_EMBEDDER, type ProductSearchDocument } from '#shared/types/search'
import { IMAGE_EMBEDDER, type ImageEmbedderConfig } from '#shared/types/image_search'

/**
 * Pilote Meilisearch (#112), sans serveur : `fetch` est remplacé par un double
 * qui enregistre les requêtes et répond comme le ferait Meilisearch (index
 * absent → 404 `index_not_found`, écritures → tâche, tâche → `succeeded`).
 */
interface Recorded {
  method: string
  path: string
  body: unknown
}

function stubMeilisearch(
  options: {
    existing?: string[]
    failTasks?: boolean
    /** Statut de `GET /health` ; l'absence de réponse est simulée par `unreachable`. */
    health?: string
    unreachable?: boolean
    /** Identifiants que contient l'index (`GET /indexes/:uid/documents`). */
    documentIds?: number[]
    /** Embedders déjà configurés sur l'index (`GET …/settings/embedders`). */
    embedders?: Record<string, unknown>
  } = {}
) {
  const calls: Recorded[] = []
  const indexes = new Set(options.existing ?? [])
  let taskUid = 0

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })

  const original = globalThis.fetch
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(
      typeof input === 'string' ? input : ((input as Request).url ?? String(input))
    )
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = url.pathname
    const raw = init?.body
    calls.push({ method, path, body: typeof raw === 'string' ? JSON.parse(raw) : raw })

    if (options.unreachable) throw new TypeError('fetch failed')
    if (method === 'GET' && path === '/health')
      return json(200, { status: options.health ?? 'available' })

    if (method === 'GET' && path === '/tasks') {
      return json(200, {
        results: [
          {
            uid: 9,
            indexUid: 'x',
            status: 'failed',
            type: 'documentAdditionOrUpdate',
            enqueuedAt: '2026-11-06T10:00:00.000Z',
            finishedAt: '2026-11-06T10:00:01.000Z',
            error: { message: 'boom', code: 'internal', type: 'internal', link: '' },
          },
        ],
        total: 1,
        limit: 10,
        from: 9,
        next: null,
      })
    }

    if (method === 'GET' && path.endsWith('/settings/embedders')) {
      return json(200, options.embedders ?? {})
    }

    const stats = path.match(/^\/indexes\/([^/]+)\/stats$/)
    if (method === 'GET' && stats) {
      return indexes.has(stats[1])
        ? json(200, { numberOfDocuments: 3, isIndexing: true, fieldDistribution: {} })
        : json(404, { message: 'not found', code: 'index_not_found', type: 'invalid_request' })
    }

    const documents = path.match(/^\/indexes\/([^/]+)\/documents$/)
    if (method === 'GET' && documents) {
      if (!indexes.has(documents[1])) {
        return json(404, { message: 'not found', code: 'index_not_found', type: 'invalid_request' })
      }
      const offset = Number(url.searchParams.get('offset') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? 20)
      const ids = options.documentIds ?? []
      return json(200, {
        results: ids.slice(offset, offset + limit).map((id) => ({ id })),
        offset,
        limit,
        total: ids.length,
      })
    }

    const task = path.match(/^\/tasks\/(\d+)$/)
    if (method === 'GET' && task) {
      return json(200, {
        uid: Number(task[1]),
        status: options.failTasks ? 'failed' : 'succeeded',
        error: options.failTasks ? { message: 'boom' } : null,
        type: 'documentAdditionOrUpdate',
      })
    }

    if (method === 'POST' && path.endsWith('/search')) {
      return json(200, {
        hits: [
          { id: 7, _rankingScore: 0.9 },
          { id: 3, _rankingScore: 0.4 },
        ],
        page: 1,
        hitsPerPage: 12,
        totalHits: 2,
        totalPages: 1,
        processingTimeMs: 1,
        query: 'x',
        facetDistribution: { 'attributes.color': { '3': 2, '7': 5 } },
      })
    }

    const index = path.match(/^\/indexes\/([^/]+)$/)
    if (method === 'GET' && index) {
      return indexes.has(index[1])
        ? json(200, { uid: index[1], primaryKey: 'id' })
        : json(404, { message: 'not found', code: 'index_not_found', type: 'invalid_request' })
    }

    if (method === 'POST' && path === '/indexes') {
      indexes.add((calls[calls.length - 1].body as { uid: string }).uid)
    }
    if (method === 'DELETE' && index) indexes.delete(index[1])

    taskUid += 1
    return json(202, {
      taskUid,
      indexUid: 'x',
      status: 'enqueued',
      type: 'x',
      enqueuedAt: new Date().toISOString(),
    })
  }) as typeof fetch

  return { calls, restore: () => (globalThis.fetch = original) }
}

function document(id: number): ProductSearchDocument {
  return {
    id,
    slug: `produit-${id}`,
    reference: 'PFC-1023',
    supplierReference: '1023',
    categoryId: 1,
    supplierId: 1,
    madeInEurope: true,
    originCountry: 'FR',
    originZone: 'france',
    stockStatus: null,
    priceMin: null,
    moq: null,
    releasedAt: null,
    isEco: false,
    attributeValueIds: [3],
    certificationIds: [],
    attributes: { color: [3] },
    names: { fr: 'Stylo' },
    descriptions: {},
    brand: null,
    keywords: {},
    marketingPoints: {},
    skus: [],
    gtins: [],
    markingTechniques: {},
    markingTechniqueIds: [],
    leadTimeDays: null,
    embeddingText: 'Stylo\nStylo\ncouleur : noir',
  }
}

test.group('Meilisearch — pilote', (group) => {
  const previous = { host: searchConfig.host, key: searchConfig.apiKey }

  group.each.setup(() => {
    searchConfig.host = 'http://meili.test'
    searchConfig.apiKey = 'key'
    return () => {
      searchConfig.host = previous.host
      searchConfig.apiKey = previous.key
    }
  })

  test('crée l’index avec ses réglages au premier envoi, une seule fois', async ({ assert }) => {
    const stub = stubMeilisearch()
    try {
      const engine = new MeilisearchEngine()
      await engine.upsert([document(1)])
      await engine.upsert([document(2)])

      const created = stub.calls.filter(
        (call) => call.method === 'POST' && call.path === '/indexes'
      )
      assert.lengthOf(created, 1)
      assert.deepInclude(created[0].body as object, {
        uid: searchConfig.index,
        primaryKey: 'id',
      })
      const settings = stub.calls.filter((call) => call.path.endsWith('/settings'))
      assert.lengthOf(settings, 1)
      assert.deepEqual(settings[0].body, productIndexSettings())
      // Embedder coupé (pas de clé en test) : réglage retiré, mots-clés seuls.
      assert.isNull((settings[0].body as { embedders: unknown }).embedders)

      const writes = stub.calls.filter((call) => call.path.endsWith('/documents'))
      assert.lengthOf(writes, 2)
    } finally {
      stub.restore()
    }
  })

  test('n’envoie rien quand il n’y a rien à écrire ni à retirer', async ({ assert }) => {
    const stub = stubMeilisearch()
    try {
      const engine = new MeilisearchEngine()
      await engine.upsert([])
      await engine.remove([])

      assert.lengthOf(stub.calls, 0)
    } finally {
      stub.restore()
    }
  })

  test('une tâche en échec lève une erreur (le job sera rejoué)', async ({ assert }) => {
    const stub = stubMeilisearch({ existing: [searchConfig.index], failTasks: true })
    try {
      await assert.rejects(
        () => new MeilisearchEngine().upsert([document(1)]),
        SearchTaskFailedException
      )
    } finally {
      stub.restore()
    }
  })

  test('la reconstruction écrit dans un index temporaire puis l’échange', async ({ assert }) => {
    const stub = stubMeilisearch({ existing: [searchConfig.index] })
    try {
      async function* batches() {
        yield [document(1), document(2)]
        yield [document(3)]
      }

      const count = await new MeilisearchEngine().replaceAll(batches())

      assert.equal(count, 3)
      const staging = `${searchConfig.index}_next`
      const order = stub.calls
        .filter((call) => call.method !== 'GET')
        .map((call) => `${call.method} ${call.path}`)
      const swapAt = order.indexOf('POST /swap-indexes')
      assert.isAbove(swapAt, -1)
      // Les documents partent dans l'index temporaire, avant l'échange.
      const stagingWrites = order.filter((entry) => entry === `POST /indexes/${staging}/documents`)
      assert.lengthOf(stagingWrites, 2)
      assert.isTrue(order.lastIndexOf(`POST /indexes/${staging}/documents`) < swapAt)
      assert.deepEqual(stub.calls.find((call) => call.path === '/swap-indexes')!.body, [
        { indexes: [searchConfig.index, staging], rename: false },
      ])
      // Les réglages vont à l'index temporaire seul : réappliqués à l'index actif,
      // un embedder `image` tout juste allumé serait refusé (documents sans vecteur).
      assert.include(order, `PATCH /indexes/${staging}/settings`)
      assert.notInclude(order, `PATCH /indexes/${searchConfig.index}/settings`)
      // L'index temporaire est supprimé à la fin, succès ou non.
      assert.equal(order[order.length - 1], `DELETE /indexes/${staging}`)
    } finally {
      stub.restore()
    }
  })

  test('un échec en cours de reconstruction laisse l’index actif intact', async ({ assert }) => {
    const stub = stubMeilisearch({ existing: [searchConfig.index] })
    try {
      async function* broken() {
        yield [document(1)]
        throw new Error('base indisponible')
      }

      await assert.rejects(() => new MeilisearchEngine().replaceAll(broken()), 'base indisponible')

      assert.isUndefined(stub.calls.find((call) => call.path === '/swap-indexes'))
      assert.isDefined(
        stub.calls.find(
          (call) => call.method === 'DELETE' && call.path === `/indexes/${searchConfig.index}_next`
        )
      )
    } finally {
      stub.restore()
    }
  })
})

test.group('Meilisearch — supervision (#176)', (group) => {
  const previous = { host: searchConfig.host, key: searchConfig.apiKey }

  group.each.setup(() => {
    searchConfig.host = 'http://meili.test'
    searchConfig.apiKey = 'key'
    return () => {
      searchConfig.host = previous.host
      searchConfig.apiKey = previous.key
    }
  })

  test('inspect : documents, écritures en cours et dernières tâches', async ({ assert }) => {
    const stub = stubMeilisearch({ existing: [searchConfig.index] })
    try {
      const info = await new MeilisearchEngine().inspect()

      assert.deepEqual(info, {
        indexExists: true,
        documents: 3,
        indexing: true,
        tasks: [
          {
            uid: 9,
            type: 'documentAdditionOrUpdate',
            status: 'failed',
            enqueuedAt: '2026-11-06T10:00:00.000Z',
            finishedAt: '2026-11-06T10:00:01.000Z',
            error: 'boom',
          },
        ],
      })
      const tasks = stub.calls.find((call) => call.path === '/tasks')
      assert.exists(tasks)
    } finally {
      stub.restore()
    }
  })

  test('inspect : un index absent n’est pas une panne', async ({ assert }) => {
    const stub = stubMeilisearch()
    try {
      const info = await new MeilisearchEngine().inspect()

      assert.isFalse(info.indexExists)
      assert.equal(info.documents, 0)
    } finally {
      stub.restore()
    }
  })

  test('inspect : un serveur injoignable ou indisponible lève', async ({ assert }) => {
    const down = stubMeilisearch({ unreachable: true })
    try {
      await assert.rejects(() => new MeilisearchEngine().inspect())
    } finally {
      down.restore()
    }

    const unavailable = stubMeilisearch({ health: 'unavailable' })
    try {
      await assert.rejects(() => new MeilisearchEngine().inspect(), /unavailable/)
    } finally {
      unavailable.restore()
    }
  })

  test('documentIds : parcourt l’index par pages', async ({ assert }) => {
    const ids = Array.from({ length: 2500 }, (_, index) => index + 1)
    const stub = stubMeilisearch({ existing: [searchConfig.index], documentIds: ids })
    try {
      const seen: number[] = []
      const sizes: number[] = []
      for await (const page of new MeilisearchEngine().documentIds()) {
        sizes.push(page.length)
        seen.push(...page)
      }

      assert.deepEqual(sizes, [1000, 1000, 500])
      assert.deepEqual(seen, ids)
    } finally {
      stub.restore()
    }
  })

  test('documentIds : un index absent donne une liste vide', async ({ assert }) => {
    const stub = stubMeilisearch()
    try {
      const seen: number[][] = []
      for await (const page of new MeilisearchEngine().documentIds()) seen.push(page)

      assert.deepEqual(seen, [])
    } finally {
      stub.restore()
    }
  })
})

test.group('Meilisearch — recherche', (group) => {
  const previous = {
    host: searchConfig.host,
    key: searchConfig.apiKey,
    embedderEnabled: searchConfig.embedder.enabled,
  }

  group.each.setup(() => {
    searchConfig.host = 'http://meili.test'
    searchConfig.apiKey = 'key'
    return () => {
      searchConfig.host = previous.host
      searchConfig.apiKey = previous.key
      searchConfig.embedder.enabled = previous.embedderEnabled
    }
  })

  test('recherche par photo : seules les fiches à image vectorisée sont candidates', ({
    assert,
  }) => {
    assert.equal(buildSearchFilter({ vector: [0.1], filter: {} }), 'hasImageVector = true')
    assert.equal(
      buildSearchFilter({ vector: [0.1], filter: { categoryId: 4 } }),
      'categoryId = 4 AND hasImageVector = true'
    )
    // Recherche par texte : le filtre du catalogue, inchangé.
    assert.isUndefined(buildSearchFilter({ filter: {} }))
    assert.equal(buildSearchFilter({ filter: { categoryId: 4 } }), 'categoryId = 4')
    assert.include(productIndexSettings().filterableAttributes ?? [], 'hasImageVector')
  })

  test('le filtre combine les critères en ET, une clause par valeur de facette', ({ assert }) => {
    assert.isUndefined(buildProductFilter({}))
    assert.isUndefined(buildProductFilter({ categoryId: null, attributeValueIds: [] }))
    assert.equal(
      buildProductFilter({ categoryId: 4, madeInEurope: true, attributeValueIds: [3, 7] }),
      'categoryId = 4 AND madeInEurope = true AND attributeValueIds = 3 AND attributeValueIds = 7'
    )
  })

  test('plafonds libres : bornes incluses, en ET avec le reste', ({ assert }) => {
    assert.deepEqual(ceilingClauses({}), [])
    assert.deepEqual(ceilingClauses({ priceMax: null, moqMax: undefined }), [])
    assert.deepEqual(ceilingClauses({ priceMax: 2, moqMax: 50, leadTimeMax: 14 }), [
      'priceMin <= 2',
      'moq <= 50',
      'leadTimeDays <= 14',
    ])
    assert.deepEqual(ceilingClauses({ priceMax: Number.NaN, leadTimeMax: 10 }), [
      'leadTimeDays <= 10',
    ])
    assert.equal(
      buildProductFilter({ categoryId: 4, priceMax: 2.5, priceRanges: [{ min: 1, max: 5 }] }),
      'categoryId = 4 AND (priceMin >= 1 AND priceMin < 5) AND priceMin <= 2.5'
    )
  })

  test('certifications (écart 4, ÉTAPE 6) : ET exact, une clause par label', ({ assert }) => {
    assert.equal(buildProductFilter({ certificationIds: [5] }), 'certificationIds = 5')
    assert.equal(
      buildProductFilter({ certificationIds: [5, 8] }),
      'certificationIds = 5 AND certificationIds = 8'
    )
    // Combiné avec les autres critères : ET entre tout.
    assert.equal(
      buildProductFilter({ categoryId: 4, attributeValueIds: [3], certificationIds: [5] }),
      'categoryId = 4 AND attributeValueIds = 3 AND certificationIds = 5'
    )
    // Aucun label : aucune clause de certification.
    assert.isUndefined(buildProductFilter({ certificationIds: [] }))
  })

  test('provenance (écart 9) : les zones cochées se combinent en OU, groupées', ({ assert }) => {
    assert.equal(buildProductFilter({ originZones: ['france'] }), "(originZone = 'france')")
    assert.equal(
      buildProductFilter({ originZones: ['france', 'europe'] }),
      "(originZone = 'france' OR originZone = 'europe')"
    )
    // Combiné avec une catégorie : ET entre critères, OU interne pour la zone.
    assert.equal(
      buildProductFilter({ categoryId: 4, originZones: ['france', 'europe'] }),
      "categoryId = 4 AND (originZone = 'france' OR originZone = 'europe')"
    )
    // Zone vide ou inconnue : aucune clause de provenance.
    assert.isUndefined(buildProductFilter({ originZones: [] }))
  })

  test('nouveautés (écart 5) : filtre d’intervalle sur releasedAt (timestamp)', ({ assert }) => {
    assert.equal(buildProductFilter({ releasedAfter: 1_700_000_000 }), 'releasedAt >= 1700000000')
    assert.equal(
      buildProductFilter({ categoryId: 4, releasedAfter: 1_700_000_000 }),
      'categoryId = 4 AND releasedAt >= 1700000000'
    )
    // Pas de seuil : aucune clause de nouveauté.
    assert.isUndefined(buildProductFilter({ releasedAfter: null }))
  })

  test('tranches prix/MOQ (plan L125) : `[min, max[`, OU entre tranches, groupé', ({ assert }) => {
    // Tranche bornée des deux côtés : les deux bornes, groupées.
    assert.equal(
      buildProductFilter({ priceRanges: [{ min: 1, max: 2 }] }),
      '(priceMin >= 1 AND priceMin < 2)'
    )
    // Borne ouverte d'un côté : une seule borne, sans groupe inutile.
    assert.equal(buildProductFilter({ priceRanges: [{ min: null, max: 1 }] }), 'priceMin < 1')
    assert.equal(buildProductFilter({ priceRanges: [{ min: 25, max: null }] }), 'priceMin >= 25')
    // Plusieurs tranches d'un même champ : OU, le tout groupé.
    assert.equal(
      buildProductFilter({
        priceRanges: [
          { min: null, max: 1 },
          { min: 2, max: 5 },
        ],
      }),
      '(priceMin < 1 OR (priceMin >= 2 AND priceMin < 5))'
    )
    // MOQ combiné au prix : ET entre les deux champs.
    assert.equal(
      buildProductFilter({
        priceRanges: [{ min: 5, max: 10 }],
        moqRanges: [{ min: 100, max: 250 }],
      }),
      '(priceMin >= 5 AND priceMin < 10) AND (moq >= 100 AND moq < 250)'
    )
    // Tranche entièrement ouverte : aucune clause.
    assert.isUndefined(buildProductFilter({ priceRanges: [{ min: null, max: null }] }))
  })

  test('tranches d’attributs EAV (plan L125) : par slug, OU interne, ET entre slugs', ({
    assert,
  }) => {
    assert.equal(
      buildProductFilter({ attributeRanges: [{ slug: 'grammage', min: 400, max: 600 }] }),
      '(attributes.grammage >= 400 AND attributes.grammage < 600)'
    )
    // Deux tranches du même attribut : OU, groupé.
    assert.equal(
      buildProductFilter({
        attributeRanges: [
          { slug: 'grammage', min: 400, max: 600 },
          { slug: 'grammage', min: 600, max: 900 },
        ],
      }),
      '((attributes.grammage >= 400 AND attributes.grammage < 600) OR (attributes.grammage >= 600 AND attributes.grammage < 900))'
    )
    // Deux attributs différents : ET entre eux.
    assert.equal(
      buildProductFilter({
        attributeRanges: [
          { slug: 'grammage', min: 400, max: null },
          { slug: 'contenance', min: null, max: 500 },
        ],
      }),
      'attributes.grammage >= 400 AND attributes.contenance < 500'
    )
    assert.isUndefined(buildProductFilter({ attributeRanges: [] }))
  })

  test('techniques de marquage : ET exact, une clause par technique', ({ assert }) => {
    assert.equal(
      buildProductFilter({ markingTechniqueIds: [4, 9] }),
      'markingTechniqueIds = 4 AND markingTechniqueIds = 9'
    )
    assert.isUndefined(buildProductFilter({ markingTechniqueIds: [] }))
  })

  test('fournisseurs : OU entre les fiches cochées, en ET avec le reste', ({ assert }) => {
    assert.equal(buildProductFilter({ supplierIds: [3, 8] }), 'supplierId IN [3, 8]')
    assert.equal(
      buildProductFilter({ categoryId: 2, supplierIds: [3] }),
      'categoryId = 2 AND supplierId IN [3]'
    )
    assert.isUndefined(buildProductFilter({ supplierIds: [] }))
    assert.deepEqual(supplierClauses(undefined), [])
  })

  test('tri : une règle par tri proposé, aucune pour la pertinence', ({ assert }) => {
    assert.isUndefined(buildProductSort(undefined))
    assert.isUndefined(buildProductSort('relevance'))
    assert.deepEqual(buildProductSort('price_asc'), ['priceMin:asc'])
    assert.deepEqual(buildProductSort('price_desc'), ['priceMin:desc'])
    assert.deepEqual(buildProductSort('newest'), ['releasedAt:desc'])
    assert.deepEqual(buildProductSort('moq_asc'), ['moq:asc'])
  })

  test('seuil de pertinence transmis au moteur, pas de tri', async ({ assert }) => {
    const stub = stubMeilisearch()
    try {
      await new MeilisearchEngine().search({
        query: 'gourde',
        semanticRatio: 0,
        filter: {},
        page: 1,
        perPage: 12,
        rankingScoreThreshold: 0.3,
      })

      const body = stub.calls.find((entry) => entry.path.endsWith('/search'))!.body as object
      assert.propertyVal(body, 'rankingScoreThreshold', 0.3)
      assert.notProperty(body, 'sort')
    } finally {
      stub.restore()
    }
  })

  test('seuil nul ou absent : rien n’est envoyé', async ({ assert }) => {
    const stub = stubMeilisearch()
    try {
      const engine = new MeilisearchEngine()
      const request = { query: 'gourde', semanticRatio: 0, filter: {}, page: 1, perPage: 12 }
      await engine.search(request)
      await engine.search({ ...request, rankingScoreThreshold: 0 })

      const bodies = stub.calls
        .filter((entry) => entry.path.endsWith('/search'))
        .map((entry) => entry.body as object)
      assert.lengthOf(bodies, 2)
      bodies.forEach((body) => assert.notProperty(body, 'rankingScoreThreshold'))
    } finally {
      stub.restore()
    }
  })

  test('tri explicite : la règle est envoyée et le seuil de pertinence est levé', async ({
    assert,
  }) => {
    const stub = stubMeilisearch()
    try {
      await new MeilisearchEngine().search({
        query: 'gourde',
        semanticRatio: 0,
        filter: {},
        page: 1,
        perPage: 12,
        sort: 'price_asc',
        rankingScoreThreshold: 0.3,
      })

      const body = stub.calls.find((entry) => entry.path.endsWith('/search'))!.body as object
      assert.deepPropertyVal(body, 'sort', ['priceMin:asc'])
      assert.notProperty(body, 'rankingScoreThreshold')
    } finally {
      stub.restore()
    }
  })

  test('requête hybride : Meilisearch vectorise la requête, aucun vecteur n’est envoyé', async ({
    assert,
  }) => {
    const stub = stubMeilisearch()
    searchConfig.embedder.enabled = true
    try {
      const hits = await new MeilisearchEngine().search({
        query: 'crayon bleu',
        semanticRatio: 0.4,
        filter: { categoryId: 2, attributeValueIds: [5] },
        page: 2,
        perPage: 12,
      })

      assert.deepEqual(hits, { ids: [7, 3], total: 2, scores: [0.9, 0.4] })
      const call = stub.calls.find((entry) => entry.path.endsWith('/search'))!
      assert.equal(call.path, `/indexes/${searchConfig.index}/search`)
      assert.deepInclude(call.body as object, {
        q: 'crayon bleu',
        filter: 'categoryId = 2 AND attributeValueIds = 5',
        page: 2,
        hitsPerPage: 12,
        hybrid: { embedder: SEARCH_EMBEDDER, semanticRatio: 0.4 },
      })
      assert.notProperty(call.body as object, 'vector')
      // Une recherche ne crée ni index ni réglages.
      assert.isUndefined(stub.calls.find((entry) => entry.path.endsWith('/settings')))
    } finally {
      stub.restore()
    }
  })

  test('recherche par image : vecteur de l’application sur l’embedder image, sans mots-clés', async ({
    assert,
  }) => {
    const stub = stubMeilisearch()
    try {
      await new MeilisearchEngine().search({
        query: '',
        semanticRatio: 1,
        vector: [0.1, 0.2, 0.3],
        rankingScoreThreshold: 0.6,
        filter: { categoryId: 2 },
        page: 1,
        perPage: 12,
      })

      const call = stub.calls.find((entry) => entry.path.endsWith('/search'))!
      assert.deepInclude(call.body as object, {
        q: '',
        filter: 'categoryId = 2 AND hasImageVector = true',
        vector: [0.1, 0.2, 0.3],
        hybrid: { embedder: IMAGE_EMBEDDER, semanticRatio: 1 },
        rankingScoreThreshold: 0.6,
      })
    } finally {
      stub.restore()
    }
  })

  test('buildHybridOptions : vecteur fourni, texte hybride, ou mots-clés seuls', ({ assert }) => {
    assert.deepEqual(buildHybridOptions({ vector: [1, 0], semanticRatio: 0 }, false), {
      vector: [1, 0],
      hybrid: { embedder: IMAGE_EMBEDDER, semanticRatio: 1 },
    })
    assert.deepEqual(buildHybridOptions({ semanticRatio: 0.4 }, true), {
      hybrid: { embedder: SEARCH_EMBEDDER, semanticRatio: 0.4 },
    })
    assert.deepEqual(buildHybridOptions({ semanticRatio: 0.4 }, false), {})
    assert.deepEqual(buildHybridOptions({ semanticRatio: 0 }, true), {})
  })

  test('distributions de facettes : facets demandés, limit 0, lecture de facetDistribution', async ({
    assert,
  }) => {
    const stub = stubMeilisearch()
    try {
      const distribution = await new MeilisearchEngine().facetDistribution({
        query: '',
        filter: { categoryId: 2, madeInEurope: true },
        facets: ['attributes.color', 'attributes.material'],
      })

      assert.deepEqual(distribution, { 'attributes.color': { '3': 2, '7': 5 } })
      const call = stub.calls.find((entry) => entry.path.endsWith('/search'))!
      assert.deepInclude(call.body as object, {
        q: '',
        filter: 'categoryId = 2 AND madeInEurope = true',
        facets: ['attributes.color', 'attributes.material'],
        limit: 0,
      })
      // Une distribution de facettes ne crée ni index ni réglages.
      assert.isUndefined(stub.calls.find((entry) => entry.path.endsWith('/settings')))
    } finally {
      stub.restore()
    }
  })

  test('distribution classée comme le catalogue : hybride et seuil de pertinence transmis', async ({
    assert,
  }) => {
    searchConfig.embedder.enabled = true
    const stub = stubMeilisearch()
    try {
      await new MeilisearchEngine().facetDistribution({
        query: 'mug',
        filter: {},
        facets: ['categoryId'],
        semanticRatio: 0.5,
        rankingScoreThreshold: 0.3,
      })

      const call = stub.calls.find((entry) => entry.path.endsWith('/search'))!
      assert.deepInclude(call.body as object, {
        q: 'mug',
        facets: ['categoryId'],
        limit: 0,
        hybrid: { embedder: 'default', semanticRatio: 0.5 },
        rankingScoreThreshold: 0.3,
      })
    } finally {
      stub.restore()
    }
  })

  test('distribution sans classement demandé : mots-clés seuls, sans seuil', async ({ assert }) => {
    searchConfig.embedder.enabled = true
    const stub = stubMeilisearch()
    try {
      await new MeilisearchEngine().facetDistribution({
        query: 'mug',
        filter: {},
        facets: ['categoryId'],
      })

      const body = stub.calls.find((entry) => entry.path.endsWith('/search'))!.body as object
      assert.notProperty(body, 'hybrid')
      assert.notProperty(body, 'rankingScoreThreshold')
    } finally {
      stub.restore()
    }
  })

  test('aucun champ de facette demandé : rien n’est envoyé au moteur', async ({ assert }) => {
    const stub = stubMeilisearch()
    try {
      const distribution = await new MeilisearchEngine().facetDistribution({
        query: '',
        filter: {},
        facets: [],
      })

      assert.deepEqual(distribution, {})
      assert.isUndefined(stub.calls.find((entry) => entry.path.endsWith('/search')))
    } finally {
      stub.restore()
    }
  })

  test('ratio nul ou embedder coupé : mots-clés seuls, pas de hybrid', async ({ assert }) => {
    const stub = stubMeilisearch()
    try {
      searchConfig.embedder.enabled = true
      await new MeilisearchEngine().search({
        query: 'crayon',
        semanticRatio: 0,
        filter: {},
        page: 1,
        perPage: 12,
      })
      searchConfig.embedder.enabled = false
      await new MeilisearchEngine().search({
        query: 'crayon',
        semanticRatio: 0.5,
        filter: {},
        page: 1,
        perPage: 12,
      })

      for (const call of stub.calls.filter((entry) => entry.path.endsWith('/search'))) {
        assert.notProperty(call.body as object, 'hybrid')
        assert.notProperty(call.body as object, 'filter')
      }
    } finally {
      stub.restore()
    }
  })
})

test.group('Meilisearch — embedder', (group) => {
  const previous = { ...searchConfig.embedder }

  group.each.setup(() => {
    return () => {
      Object.assign(searchConfig.embedder, previous)
    }
  })

  type Embedder = typeof searchConfig.embedder

  const HUGGING_FACE: Embedder = {
    enabled: true,
    provider: 'huggingface',
    url: '',
    apiKey: undefined,
    model: 'intfloat/multilingual-e5-base',
    dimensions: 1024,
    distribution: { mean: 0.88, sigma: 0.06 },
  }

  const MISTRAL: Embedder = {
    enabled: true,
    provider: 'mistral',
    url: 'https://api.mistral.ai/v1/embeddings',
    apiKey: 'secret',
    model: 'mistral-embed',
    dimensions: 1024,
    distribution: null,
  }

  const IMAGE: ImageEmbedderConfig = {
    enabled: true,
    provider: 'mistral',
    model: 'multimodal-embed',
    revision: 'main',
    cacheDir: 'tmp/models',
    url: 'https://api.mistral.ai/v1/embeddings',
    apiKey: 'secret',
    dimensions: 1024,
    timeoutMs: 15_000,
    textTimeoutMs: 3_000,
    textWeight: 0.35,
    scoreThreshold: 0,
    distribution: null,
  }

  test('embedder image : userProvided, dimension déclarée, à côté de celui du texte', ({
    assert,
  }) => {
    const embedders = buildEmbedders(HUGGING_FACE, IMAGE)!

    assert.deepEqual(embedders[IMAGE_EMBEDDER], { source: 'userProvided', dimensions: 1024 })
    assert.equal(embedders[SEARCH_EMBEDDER]?.source, 'huggingFace')
  })

  test('embedder image seul : le texte coupé ne le retire pas', ({ assert }) => {
    const embedders = buildEmbedders({ ...HUGGING_FACE, enabled: false }, IMAGE)!

    assert.deepEqual(Object.keys(embedders), [IMAGE_EMBEDDER])
  })

  test('embedder image : la distribution mesurée est déclarée, éteint il est absent', ({
    assert,
  }) => {
    const measured = buildEmbedders(HUGGING_FACE, {
      ...IMAGE,
      distribution: { mean: 0.4, sigma: 0.1 },
    })!
    assert.deepEqual(measured[IMAGE_EMBEDDER], {
      source: 'userProvided',
      dimensions: 1024,
      distribution: { mean: 0.4, sigma: 0.1 },
    })

    const off = buildEmbedders(HUGGING_FACE, { ...IMAGE, enabled: false })!
    assert.notProperty(off, IMAGE_EMBEDDER)
  })

  test('withRemovedEmbedders : un embedder coupé depuis est retiré nommément', ({ assert }) => {
    const text = buildEmbedders(HUGGING_FACE, { ...IMAGE, enabled: false })!

    // Index neuf : rien à retirer, les réglages partent tels quels.
    assert.deepEqual(withRemovedEmbedders(text, []), text)
    // La similarité a été coupée : l'embedder `image` encore en place reçoit `null`.
    assert.deepEqual(withRemovedEmbedders(text, [SEARCH_EMBEDDER, IMAGE_EMBEDDER]), {
      [IMAGE_EMBEDDER]: null,
      ...text,
    })
    // Symétrique : le texte coupé, l'image gardée.
    const image = buildEmbedders({ ...HUGGING_FACE, enabled: false }, IMAGE)!
    assert.deepEqual(withRemovedEmbedders(image, [SEARCH_EMBEDDER, IMAGE_EMBEDDER]), {
      [SEARCH_EMBEDDER]: null,
      ...image,
    })
    // Tous coupés : `null` retire tout.
    assert.isNull(withRemovedEmbedders(null, [SEARCH_EMBEDDER, IMAGE_EMBEDDER]))
  })

  test('réglages réappliqués : l’embedder image resté sur l’index est retiré', async ({
    assert,
  }) => {
    const stub = stubMeilisearch({
      existing: [searchConfig.index],
      embedders: { [SEARCH_EMBEDDER]: {}, [IMAGE_EMBEDDER]: {} },
    })
    const saved = {
      host: searchConfig.host,
      text: { ...searchConfig.embedder },
      image: { ...searchConfig.imageEmbedder },
    }
    searchConfig.host = 'http://meili.test'
    Object.assign(searchConfig.embedder, HUGGING_FACE)
    searchConfig.imageEmbedder.enabled = false
    try {
      await new MeilisearchEngine().refreshSettings()

      const call = stub.calls.find(
        (entry) => entry.method === 'PATCH' && entry.path.endsWith('/settings')
      )!
      const embedders = (call.body as { embedders: Record<string, unknown> }).embedders
      assert.isNull(embedders[IMAGE_EMBEDDER])
      assert.property(embedders, SEARCH_EMBEDDER)
    } finally {
      searchConfig.host = saved.host
      Object.assign(searchConfig.embedder, saved.text)
      Object.assign(searchConfig.imageEmbedder, saved.image)
      stub.restore()
    }
  })

  test('coupé, aucun embedder : le réglage est retiré', ({ assert }) => {
    assert.isNull(buildEmbedders({ ...HUGGING_FACE, enabled: false }))
    assert.isNull(buildEmbedders({ ...MISTRAL, enabled: false }))
  })

  test('huggingface : Meilisearch fait tourner le modèle lui-même, sans clé ni URL', ({
    assert,
  }) => {
    const embedders = buildEmbedders(HUGGING_FACE)!

    assert.deepEqual(embedders[SEARCH_EMBEDDER], {
      source: 'huggingFace',
      model: 'intfloat/multilingual-e5-base',
      documentTemplate: '{{ doc.embeddingText }}',
      documentTemplateMaxBytes: 2000,
      // Scores sémantiques recalés pour se comparer aux scores par mots-clés.
      distribution: { mean: 0.88, sigma: 0.06 },
    })
  })

  test('Mistral : Meilisearch vectorise embeddingText par lots via l’API OpenAI-compatible', ({
    assert,
  }) => {
    const embedders = buildEmbedders(MISTRAL)!

    assert.deepEqual(embedders[SEARCH_EMBEDDER], {
      source: 'rest',
      url: 'https://api.mistral.ai/v1/embeddings',
      apiKey: 'secret',
      dimensions: 1024,
      documentTemplate: '{{ doc.embeddingText }}',
      documentTemplateMaxBytes: 2000,
      request: { model: 'mistral-embed', input: ['{{text}}', '{{..}}'] },
      response: { data: [{ embedding: '{{embedding}}' }, '{{..}}'] },
    })
  })

  test('endpoint compatible OpenAI : la dimension est demandée au modèle', ({ assert }) => {
    const embedders = buildEmbedders({
      ...MISTRAL,
      provider: 'openai-compatible',
      url: 'http://ollama:11434/v1/embeddings',
      model: 'bge-m3',
    })!

    const embedder = embedders[SEARCH_EMBEDDER] as { request: Record<string, unknown> }
    assert.deepEqual(embedder.request, {
      model: 'bge-m3',
      input: ['{{text}}', '{{..}}'],
      dimensions: 1024,
    })
  })

  test('réglages : champs cherchables du plus au moins déterminant, tris, facettes', ({
    assert,
  }) => {
    const settings = productIndexSettings({ facetSlugs: ['color'] })

    assert.deepEqual(settings.searchableAttributes, [
      'names',
      'reference',
      'supplierReference',
      'skus',
      'gtins',
      'brand',
      'keywords',
      'markingTechniques',
      'marketingPoints',
      'descriptions',
    ])
    assert.sameMembers(settings.sortableAttributes as string[], ['priceMin', 'moq', 'releasedAt'])
    assert.includeMembers(settings.filterableAttributes as string[], [
      'markingTechniqueIds',
      'leadTimeDays',
      'attributes.color',
    ])
    // Fournisseurs triés par nombre de produits : le plafond garde les plus fournis.
    assert.deepEqual(settings.faceting, {
      maxValuesPerFacet: 1000,
      sortFacetValuesBy: { supplierId: 'count' },
    })
  })

  test('réglages : les synonymes du référentiel sont appliqués, vides par défaut', ({ assert }) => {
    assert.deepEqual(productIndexSettings().synonyms, {})
    assert.deepEqual(productIndexSettings({ synonyms: { gourde: ['bouteille'] } }).synonyms, {
      gourde: ['bouteille'],
    })
  })

  test('les réglages de l’index embarquent l’embedder quand il est actif', ({ assert }) => {
    Object.assign(searchConfig.embedder, HUGGING_FACE)

    const settings = productIndexSettings()

    assert.property(settings.embedders as object, SEARCH_EMBEDDER)
    assert.include(settings.searchableAttributes as string[], 'names')
    // Le texte vectorisé n'est pas un champ cherchable : seul l'embedder le lit.
    assert.notInclude(settings.searchableAttributes as string[], 'embeddingText')
  })
})
