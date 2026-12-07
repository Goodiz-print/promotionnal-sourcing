import { test } from '@japa/runner'
import { TimeoutError, sequentially, withTimeout } from '#shared/helpers/async'

const after = <T>(delayMs: number, value: T) =>
  new Promise<T>((resolve) => setTimeout(() => resolve(value), delayMs))

test.group('withTimeout', () => {
  test('rend le résultat quand le travail finit à temps', async ({ assert }) => {
    let timedOut = false
    const result = await withTimeout(after(5, 'ok'), 200, () => (timedOut = true))
    assert.equal(result, 'ok')
    assert.isFalse(timedOut)
  })

  test('rejette par TimeoutError et prévient quand le délai est dépassé', async ({ assert }) => {
    let timedOut = false
    await assert.rejects(
      () => withTimeout(after(200, 'trop tard'), 10, () => (timedOut = true)),
      'timed out after 10 ms'
    )
    assert.isTrue(timedOut)
  })

  test('l’erreur de délai est reconnaissable', async ({ assert }) => {
    const error = await withTimeout(after(200, null), 5).catch((caught: unknown) => caught)
    assert.instanceOf(error, TimeoutError)
  })

  test('propage l’erreur du travail, sans prévenir d’un délai', async ({ assert }) => {
    let timedOut = false
    await assert.rejects(
      () => withTimeout(Promise.reject(new Error('boom')), 200, () => (timedOut = true)),
      'boom'
    )
    assert.isFalse(timedOut)
  })
})

test.group('sequentially', () => {
  test('traite les éléments un par un, dans l’ordre, et rend les résultats', async ({ assert }) => {
    const log: string[] = []
    const results = await sequentially([30, 5, 15], async (delay, index) => {
      log.push(`start ${index}`)
      await new Promise((resolve) => setTimeout(resolve, delay))
      log.push(`end ${index}`)
      return delay * 2
    })

    assert.deepEqual(results, [60, 10, 30])
    assert.deepEqual(log, ['start 0', 'end 0', 'start 1', 'end 1', 'start 2', 'end 2'])
  })

  test('liste vide : aucun appel', async ({ assert }) => {
    assert.deepEqual(await sequentially([], async () => assert.fail('ne doit pas être appelé')), [])
  })

  test('un rejet interrompt la suite', async ({ assert }) => {
    const seen: number[] = []
    await assert.rejects(
      () =>
        sequentially([1, 2, 3], async (value) => {
          seen.push(value)
          if (value === 2) throw new Error('boom')
        }),
      'boom'
    )
    assert.deepEqual(seen, [1, 2])
  })
})
