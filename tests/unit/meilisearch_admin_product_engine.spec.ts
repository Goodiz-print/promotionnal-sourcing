import { test } from '@japa/runner'
import searchConfig from '#config/search'
import MeilisearchAdminProductEngine, {
  ADMIN_PRODUCT_INDEX_SETTINGS,
} from '#services/search/meilisearch_admin_product_engine'
import { SearchTaskFailedException } from '#exceptions/search_errors'
import {
  ADMIN_PRODUCT_SEARCH_MAX_HITS,
  type AdminProductSearchDocument,
} from '#shared/types/admin_product'
import { stubMeilisearch } from '#tests/utils/meilisearch_stub'

/** Pilote de l'index admin (#340), contre un `fetch` simulé. */
function document(id: number): AdminProductSearchDocument {
  return {
    id,
    slug: `produit-${id}`,
    reference: `PS-${id}`,
    supplierReference: `SUP-${id}`,
    names: ['Stylo'],
    skus: [`SKU-${id}`],
  }
}

async function* batches(...lots: AdminProductSearchDocument[][]) {
  yield* lots
}

const live = () => searchConfig.adminIndex
const staging = () => `${searchConfig.adminIndex}_next`

test.group('Meilisearch — index admin (#340)', (group) => {
  const previous = { host: searchConfig.host, key: searchConfig.apiKey }

  group.each.setup(() => {
    searchConfig.host = 'http://meili.test'
    searchConfig.apiKey = 'key'
    return () => {
      searchConfig.host = previous.host
      searchConfig.apiKey = previous.key
    }
  })

  test('index absent : les écritures ciblées sont ignorées, rien n’est créé', async ({
    assert,
  }) => {
    const stub = stubMeilisearch()
    try {
      const engine = new MeilisearchAdminProductEngine()
      await engine.upsert([document(1)])
      await engine.remove([2])

      const writes = stub.calls.filter((call) => call.method !== 'GET')
      assert.deepEqual(writes, [])
    } finally {
      stub.restore()
    }
  })

  test('index présent : upsert et remove écrivent, l’existence est vérifiée une fois', async ({
    assert,
  }) => {
    const stub = stubMeilisearch({ existing: [live()] })
    try {
      const engine = new MeilisearchAdminProductEngine()
      await engine.upsert([document(1)])
      await engine.remove([2])

      const lookups = stub.calls.filter(
        (call) => call.method === 'GET' && call.path === `/indexes/${live()}`
      )
      assert.lengthOf(lookups, 1)
      const added = stub.calls.find(
        (call) => call.method === 'POST' && call.path === `/indexes/${live()}/documents`
      )
      assert.deepEqual(added?.body, [document(1)])
      const deleted = stub.calls.find(
        (call) =>
          call.method === 'POST' && call.path === `/indexes/${live()}/documents/delete-batch`
      )
      assert.deepEqual(deleted?.body, [2])
    } finally {
      stub.restore()
    }
  })

  test('une tâche en échec lève SearchTaskFailedException', async ({ assert }) => {
    const stub = stubMeilisearch({ existing: [live()], failTasks: true })
    try {
      await assert.rejects(
        () => new MeilisearchAdminProductEngine().upsert([document(1)]),
        SearchTaskFailedException
      )
    } finally {
      stub.restore()
    }
  })

  test('search : mots-clés seuls, tous les mots exigés, identifiants seuls', async ({ assert }) => {
    const stub = stubMeilisearch({ existing: [live()] })
    try {
      const ids = await new MeilisearchAdminProductEngine().search(
        'stylo bleu',
        ADMIN_PRODUCT_SEARCH_MAX_HITS
      )

      assert.deepEqual(ids, [7, 3])
      const request = stub.calls.find((call) => call.path === `/indexes/${live()}/search`)
      assert.deepEqual(request?.body, {
        q: 'stylo bleu',
        limit: ADMIN_PRODUCT_SEARCH_MAX_HITS,
        attributesToRetrieve: ['id'],
        matchingStrategy: 'all',
      })
    } finally {
      stub.restore()
    }
  })

  test('search : un serveur injoignable lève (l’appelant retombe sur PostgreSQL)', async ({
    assert,
  }) => {
    const stub = stubMeilisearch({ unreachable: true })
    try {
      await assert.rejects(() => new MeilisearchAdminProductEngine().search('x', 10))
    } finally {
      stub.restore()
    }
  })

  test('replaceAll, premier passage : index temporaire réglé puis renommé', async ({ assert }) => {
    const stub = stubMeilisearch()
    try {
      const count = await new MeilisearchAdminProductEngine().replaceAll(
        batches([document(1), document(2)], [document(3)])
      )

      assert.equal(count, 3)
      const created = stub.calls.filter(
        (call) => call.method === 'POST' && call.path === '/indexes'
      )
      assert.deepEqual(
        created.map((call) => (call.body as { uid: string }).uid),
        [staging()]
      )
      const settings = stub.calls.find(
        (call) => call.method === 'PATCH' && call.path === `/indexes/${staging()}/settings`
      )
      assert.deepEqual(settings?.body, ADMIN_PRODUCT_INDEX_SETTINGS)
      const swap = stub.calls.find((call) => call.path === '/swap-indexes')
      assert.deepEqual(swap?.body, [{ indexes: [staging(), live()], rename: true }])
    } finally {
      stub.restore()
    }
  })

  test('replaceAll, index existant : échange sans renommage, puis écritures ciblées', async ({
    assert,
  }) => {
    const stub = stubMeilisearch({ existing: [live()] })
    try {
      const engine = new MeilisearchAdminProductEngine()
      await engine.replaceAll(batches([document(1)]))
      await engine.upsert([document(1)])

      const swap = stub.calls.find((call) => call.path === '/swap-indexes')
      assert.deepEqual(swap?.body, [{ indexes: [live(), staging()], rename: false }])
      assert.isDefined(
        stub.calls.find((call) => call.method === 'DELETE' && call.path === `/indexes/${staging()}`)
      )
      const added = stub.calls.filter(
        (call) => call.method === 'POST' && call.path === `/indexes/${live()}/documents`
      )
      assert.lengthOf(added, 1)
    } finally {
      stub.restore()
    }
  })

  test('réglages : identifiants sans tolérance aux fautes, aucun embedder', ({ assert }) => {
    assert.deepEqual(ADMIN_PRODUCT_INDEX_SETTINGS.searchableAttributes, [
      'reference',
      'supplierReference',
      'skus',
      'slug',
      'names',
    ])
    assert.sameMembers(ADMIN_PRODUCT_INDEX_SETTINGS.typoTolerance?.disableOnAttributes ?? [], [
      'reference',
      'supplierReference',
      'skus',
      'slug',
    ])
    assert.notProperty(ADMIN_PRODUCT_INDEX_SETTINGS, 'embedders')
    assert.deepEqual(ADMIN_PRODUCT_INDEX_SETTINGS.pagination, {
      maxTotalHits: ADMIN_PRODUCT_SEARCH_MAX_HITS,
    })
  })
})
