import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import ServerBundleGuardMiddleware from '#middleware/server_bundle_guard_middleware'

/** Contexte minimal : l'URL lue et la réponse 404 éventuelle. */
function fakeContext(url: string) {
  const sent: { notFound: unknown[] } = { notFound: [] }
  const response = { notFound: (body: unknown) => void sent.notFound.push(body) }
  const ctx = { request: { url: () => url }, response } as unknown as HttpContext
  return { ctx, sent }
}

test.group('ServerBundleGuardMiddleware', () => {
  test('le bundle SSR répond 404 sans passer au middleware suivant', async ({ assert }) => {
    const { ctx, sent } = fakeContext('/assets/server/ssr.js')
    let nextCalled = false

    await new ServerBundleGuardMiddleware().handle(ctx, async () => {
      nextCalled = true
    })

    assert.isFalse(nextCalled)
    assert.lengthOf(sent.notFound, 1)
  })

  test('un asset versionné passe au middleware suivant', async ({ assert }) => {
    const { ctx, sent } = fakeContext('/assets/app-CuxKWy6f.js')
    let nextCalled = false

    await new ServerBundleGuardMiddleware().handle(ctx, async () => {
      nextCalled = true
    })

    assert.isTrue(nextCalled)
    assert.lengthOf(sent.notFound, 0)
  })
})
