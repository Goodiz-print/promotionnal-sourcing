import { test } from '@japa/runner'
import type { BrowserContext } from 'playwright'
import { awaitedLoginDecorator } from '#tests/browser/utils/login'

/**
 * Contexte factice qui reproduit `@adonisjs/auth` : `loginAs` lance
 * `setSession` sans l'attendre, et la session n'est posée qu'après un délai.
 */
function makeContext() {
  const state = { sessionSet: false }
  const context = {
    async setSession() {
      await new Promise((resolve) => setTimeout(resolve, 20))
      state.sessionSet = true
    },
    async loginAs() {
      void context.setSession()
    },
  }
  return { context: context as unknown as BrowserContext, state }
}

test.group('loginAs attend la session (e2e)', () => {
  test('sans le décorateur, loginAs rend la main avant la session', async ({ assert }) => {
    const { context, state } = makeContext()
    await context.loginAs({} as never)
    assert.isFalse(state.sessionSet)
  })

  test('avec le décorateur, la session est posée quand loginAs se résout', async ({ assert }) => {
    const { context, state } = makeContext()
    awaitedLoginDecorator.context!(context)
    await context.loginAs({} as never)
    assert.isTrue(state.sessionSet)
  })

  test('setSession appelé directement renvoie toujours sa promesse', async ({ assert }) => {
    const { context, state } = makeContext()
    awaitedLoginDecorator.context!(context)
    await context.setSession({})
    assert.isTrue(state.sessionSet)
  })
})
