import { test } from '@japa/runner'
import ReferenceDataCache from '#services/reference_data/reference_data_cache'
import type { ReferenceDataKind, ReferenceDataVersionStore } from '#shared/types/reference_data'

/** Horloge pilotée par le test. */
function clock(start = 1_000) {
  let now = start
  return { now: () => now, advance: (ms: number) => (now += ms) }
}

/** Chargement qui compte ses appels et rend `value-<n>`. */
function counter() {
  let calls = 0
  return {
    load: async () => `value-${++calls}`,
    get calls() {
      return calls
    },
  }
}

test.group('ReferenceDataCache', () => {
  test('lecture : un seul chargement tant que l’entrée vit', async ({ assert }) => {
    const time = clock()
    const cache = new ReferenceDataCache({ ttlMs: 1_000, now: time.now })
    const loader = counter()

    assert.equal(await cache.remember('categories', loader.load), 'value-1')
    time.advance(999)
    assert.equal(await cache.remember('categories', loader.load), 'value-1')
    assert.equal(loader.calls, 1)
    assert.isTrue(cache.has('categories'))
  })

  test('expiration : rechargé une fois la durée de vie écoulée', async ({ assert }) => {
    const time = clock()
    const cache = new ReferenceDataCache({ ttlMs: 1_000, now: time.now })
    const loader = counter()

    await cache.remember('categories', loader.load)
    time.advance(1_000)

    assert.isFalse(cache.has('categories'))
    assert.equal(await cache.remember('categories', loader.load), 'value-2')
  })

  test('lectures concurrentes d’une entrée froide : un seul chargement', async ({ assert }) => {
    const cache = new ReferenceDataCache({ ttlMs: 1_000 })
    const loader = counter()

    const values = await Promise.all([
      cache.remember('certifications', loader.load),
      cache.remember('certifications', loader.load),
    ])

    assert.deepEqual(values, ['value-1', 'value-1'])
    assert.equal(loader.calls, 1)
  })

  test('invalidation ciblée : seul le jeu donné est rechargé', async ({ assert }) => {
    const cache = new ReferenceDataCache({ ttlMs: 60_000 })
    const categories = counter()
    const techniques = counter()
    await cache.remember('categories', categories.load)
    await cache.remember('markingTechniques', techniques.load)

    cache.invalidate('categories')

    assert.equal(await cache.remember('categories', categories.load), 'value-2')
    assert.equal(await cache.remember('markingTechniques', techniques.load), 'value-1')
  })

  test('invalidation sans argument : tout est oublié', async ({ assert }) => {
    const cache = new ReferenceDataCache({ ttlMs: 60_000 })
    await cache.remember('categories', counter().load)
    await cache.remember('attributes', counter().load)

    cache.invalidate()

    assert.isFalse(cache.has('categories'))
    assert.isFalse(cache.has('attributes'))
  })

  test('un chargement en échec n’est pas gardé', async ({ assert }) => {
    const cache = new ReferenceDataCache({ ttlMs: 60_000 })

    await assert.rejects(
      () => cache.remember('categories', () => Promise.reject(new Error('db down'))),
      'db down'
    )

    assert.isFalse(cache.has('categories'))
    assert.equal(await cache.remember('categories', async () => 'ok'), 'ok')
  })

  test('durée de vie nulle : le cache est éteint', async ({ assert }) => {
    const cache = new ReferenceDataCache({ ttlMs: 0 })
    const loader = counter()

    await cache.remember('categories', loader.load)
    await cache.remember('categories', loader.load)

    assert.equal(loader.calls, 2)
    assert.isFalse(cache.has('categories'))
  })

  test('rechargement forcé : refusé tant que l’entrée est trop récente', async ({ assert }) => {
    const time = clock()
    const cache = new ReferenceDataCache({ ttlMs: 60_000, now: time.now })
    const loader = counter()
    await cache.remember('categories', loader.load)

    time.advance(999)
    assert.isFalse(cache.invalidateIfOlderThan('categories', 1_000))
    assert.equal(await cache.remember('categories', loader.load), 'value-1')

    time.advance(1)
    assert.isTrue(cache.invalidateIfOlderThan('categories', 1_000))
    assert.equal(await cache.remember('categories', loader.load), 'value-2')
  })

  test('rechargement forcé : un jeu absent est toujours rechargeable', async ({ assert }) => {
    const cache = new ReferenceDataCache({ ttlMs: 60_000 })
    assert.isTrue(cache.invalidateIfOlderThan('attributes', 10_000))
  })
})

/** Compteurs en mémoire partagés entre plusieurs caches : simulent la base entre process. */
function memoryStore() {
  const versions = new Map<ReferenceDataKind, number>()
  const state = { reads: 0, failReads: false, failBumps: false }
  const store: ReferenceDataVersionStore = {
    read: async () => {
      state.reads++
      if (state.failReads) throw new Error('db down')
      return new Map(versions)
    },
    bump: async (kinds) => {
      if (state.failBumps) throw new Error('db down')
      kinds.forEach((kind) => versions.set(kind, (versions.get(kind) ?? 0) + 1))
    },
  }
  return { store, versions, state }
}

test.group('ReferenceDataCache — invalidation entre process', () => {
  const CHECK_MS = 2_000

  function twoProcesses() {
    const time = clock()
    const shared = memoryStore()
    const options = { ttlMs: 600_000, now: time.now, store: shared.store, versionCheckMs: CHECK_MS }
    return {
      time,
      shared,
      web: new ReferenceDataCache(options),
      worker: new ReferenceDataCache(options),
    }
  }

  test('une invalidation du worker vide le jeu du web à sa prochaine lecture des versions', async ({
    assert,
  }) => {
    const { time, web, worker } = twoProcesses()
    const loader = counter()
    assert.equal(await web.remember('categories', loader.load), 'value-1')

    worker.invalidate('categories')
    await worker.flush()

    time.advance(CHECK_MS)
    assert.equal(await web.remember('categories', loader.load), 'value-2')
  })

  test('les autres jeux du web ne sont pas touchés', async ({ assert }) => {
    const { time, web, worker } = twoProcesses()
    await web.remember('categories', async () => 'c')
    await web.remember('attributes', async () => 'a')

    worker.invalidate('categories')
    await worker.flush()
    time.advance(CHECK_MS)
    await web.remember('attributes', async () => 'unused')

    assert.isFalse(web.has('categories'))
    assert.isTrue(web.has('attributes'))
  })

  test('entre deux lectures des versions, le jeu reste servi (un seul appel au store)', async ({
    assert,
  }) => {
    const { time, shared, web } = twoProcesses()
    const loader = counter()
    await web.remember('categories', loader.load)
    time.advance(CHECK_MS - 1)
    await web.remember('categories', loader.load)
    await web.remember('categories', loader.load)

    assert.equal(shared.state.reads, 1)
    assert.equal(loader.calls, 1)
  })

  test('lectures concurrentes des versions : une seule lecture', async ({ assert }) => {
    const { shared, web } = twoProcesses()
    await Promise.all([
      web.remember('categories', async () => 1),
      web.remember('attributes', async () => 2),
      web.remember('certifications', async () => 3),
    ])

    assert.equal(shared.state.reads, 1)
  })

  test('invalidation sans argument : tous les jeux sont publiés', async ({ assert }) => {
    const { shared, worker } = twoProcesses()
    worker.invalidate()
    await worker.flush()

    assert.equal(shared.versions.size, 6)
    assert.isTrue([...shared.versions.values()].every((version) => version === 1))
  })

  test('reset : oublie les jeux sans publier ni relire les versions tout de suite', async ({
    assert,
  }) => {
    const { time, shared, web } = twoProcesses()
    const loader = counter()
    await web.remember('categories', loader.load)

    web.reset()
    await web.flush()
    assert.isFalse(web.has('categories'))
    assert.equal(shared.versions.size, 0)

    time.advance(CHECK_MS - 1)
    assert.equal(await web.remember('categories', loader.load), 'value-2')
    assert.equal(shared.state.reads, 1)
  })

  test('store illisible : le cache sert ses entrées jusqu’à expiration, sans erreur', async ({
    assert,
  }) => {
    const { time, shared, web } = twoProcesses()
    shared.state.failReads = true
    const loader = counter()
    await web.remember('categories', loader.load)
    time.advance(CHECK_MS)
    assert.equal(await web.remember('categories', loader.load), 'value-1')
  })

  test('écriture du compteur en échec : l’invalidation locale a eu lieu, sans exception', async ({
    assert,
  }) => {
    const { shared, web } = twoProcesses()
    shared.state.failBumps = true
    await web.remember('categories', async () => 'c')

    web.invalidate('categories')
    await web.flush()

    assert.isFalse(web.has('categories'))
  })

  test('une invalidation retire un chargement en cours : il n’est plus servi', async ({
    assert,
  }) => {
    const { web } = twoProcesses()
    let release: (value: string) => void = () => undefined
    const slow = web.remember(
      'categories',
      () => new Promise<string>((resolve) => (release = resolve))
    )
    await new Promise((resolve) => setImmediate(resolve))

    web.invalidate('categories')
    const next = await web.remember('categories', async () => 'fresh')
    release('stale')

    assert.equal(next, 'fresh')
    assert.equal(await slow, 'stale', 'l’appelant déjà en attente garde sa promesse')
    assert.equal(await web.remember('categories', async () => 'unused'), 'fresh')
  })
})
