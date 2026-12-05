import { test } from '@japa/runner'
import { TimeoutError, withTimeout } from '#shared/helpers/async'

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
