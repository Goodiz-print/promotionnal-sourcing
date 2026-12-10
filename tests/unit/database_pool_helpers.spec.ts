import { test } from '@japa/runner'
import { parseDbPoolEnv, resolveDbPool } from '#shared/helpers/database_pool'
import { DB_POOL_DEFAULTS } from '#shared/types/database'

test.group('parseDbPoolEnv (DB_POOL_*, #346)', () => {
  test('absente ou vide : la valeur par défaut du réglage', ({ assert }) => {
    assert.equal(parseDbPoolEnv('DB_POOL_MIN'), 0)
    assert.equal(parseDbPoolEnv('DB_POOL_MAX', ''), 10)
    assert.equal(parseDbPoolEnv('DB_POOL_ACQUIRE_TIMEOUT_MS', '  '), 10_000)
    assert.equal(parseDbPoolEnv('DB_POOL_IDLE_TIMEOUT_MS', undefined), 30_000)
  })

  test('lit un entier, espaces ignorés', ({ assert }) => {
    assert.equal(parseDbPoolEnv('DB_POOL_MIN', '2'), 2)
    assert.equal(parseDbPoolEnv('DB_POOL_MAX', ' 12 '), 12)
    assert.equal(parseDbPoolEnv('DB_POOL_ACQUIRE_TIMEOUT_MS', '5000'), 5000)
    assert.equal(parseDbPoolEnv('DB_POOL_IDLE_TIMEOUT_MS', '60000'), 60_000)
  })

  test('accepte min 0, pas max 0', ({ assert }) => {
    assert.equal(parseDbPoolEnv('DB_POOL_MIN', '0'), 0)
    assert.throws(
      () => parseDbPoolEnv('DB_POOL_MAX', '0'),
      'DB_POOL_MAX must be an integer >= 1, got "0"'
    )
  })

  test('lève sur une valeur négative, décimale ou non numérique', ({ assert }) => {
    assert.throws(() => parseDbPoolEnv('DB_POOL_MIN', '-1'), /DB_POOL_MIN must be an integer >= 0/)
    assert.throws(() => parseDbPoolEnv('DB_POOL_MAX', '2.5'), /DB_POOL_MAX must be an integer >= 1/)
    assert.throws(() => parseDbPoolEnv('DB_POOL_ACQUIRE_TIMEOUT_MS', '10s'), /got "10s"/)
    assert.throws(() => parseDbPoolEnv('DB_POOL_IDLE_TIMEOUT_MS', '0'), /DB_POOL_IDLE_TIMEOUT_MS/)
  })

  test('lève sur une variable inconnue', ({ assert }) => {
    assert.throws(
      () => parseDbPoolEnv('DB_POOL_SIZE', '5'),
      'Unknown database pool variable "DB_POOL_SIZE"'
    )
  })
})

test.group('resolveDbPool', () => {
  test('rend les réglages tels quels quand min ≤ max', ({ assert }) => {
    const settings = { ...DB_POOL_DEFAULTS, min: 2, max: 2 }
    const pool = resolveDbPool(settings)

    assert.deepEqual(pool, settings)
    assert.notStrictEqual(pool, settings)
  })

  test('les défauts sont cohérents', ({ assert }) => {
    assert.deepEqual(resolveDbPool(DB_POOL_DEFAULTS), {
      min: 0,
      max: 10,
      acquireTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
    })
  })

  test('lève si min dépasse max', ({ assert }) => {
    assert.throws(
      () => resolveDbPool({ ...DB_POOL_DEFAULTS, min: 5, max: 3 }),
      'DB_POOL_MIN (5) must not exceed DB_POOL_MAX (3)'
    )
  })
})
