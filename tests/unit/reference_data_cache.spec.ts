import { test } from '@japa/runner'
import ReferenceDataCache from '#services/reference_data/reference_data_cache'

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
