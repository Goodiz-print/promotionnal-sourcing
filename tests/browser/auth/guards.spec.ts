import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { UserFactory } from '#database/factories/user_factory'
import { createOrganizationWithOwner } from '#tests/utils/organizations'

test.group('Gardes de navigation', (group) => {
  useBrowserApp(group)

  test('devrait rediriger un visiteur non connecté vers /fr/login avec le paramètre redirect', async ({
    visit,
  }) => {
    const page = await visit('/fr/dashboard')

    await page.assertUrlContains('/fr/login')
    await page.assertUrlContains('redirect=')
  })

  test("devrait rediriger un utilisateur non vérifié vers l'écran de vérification d'email", async ({
    visit,
    browserContext,
  }) => {
    const user = await UserFactory.apply('unverified').create()
    await browserContext.loginAs(user)

    const page = await visit('/fr/dashboard')

    await page.assertPath('/fr/email/verify')
  })

  test("devrait rediriger un utilisateur vérifié sans organisation vers l'onboarding", async ({
    visit,
    browserContext,
  }) => {
    const user = await UserFactory.create()
    await browserContext.loginAs(user)

    const page = await visit('/fr/dashboard')

    await page.assertPath('/fr/onboarding')
  })

  test('devrait rediriger un utilisateur déjà connecté qui visite /fr/login', async ({
    visit,
    browserContext,
  }) => {
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/login')

    // Le middleware `guest` redirige vers '/' (racine), qui redirige vers /fr
    // L'utilisateur ne doit plus se trouver sur /fr/login
    await page.assertTextContains('body', '') // attendre la navigation
    const url = page.url()
    if (url.endsWith('/fr/login') || url.includes('/fr/login?')) {
      throw new Error(`L'utilisateur connecté ne devrait pas rester sur /fr/login (url: ${url})`)
    }
  })
})
