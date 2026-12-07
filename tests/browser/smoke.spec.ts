import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { button } from '#tests/browser/utils/pages'
import { createOrganizationWithOwner } from '#tests/utils/organizations'
import { TEST_PASSWORD } from '#database/factories/user_factory'

test.group('Smoke navigateur', (group) => {
  useBrowserApp(group)

  test('la page de connexion se rend et connecte un utilisateur', async ({ visit }) => {
    const { owner } = await createOrganizationWithOwner()
    const page = await visit('/fr/login')
    await page.getByLabel('E-mail').fill(owner.email)
    await page.getByLabel('Mot de passe', { exact: true }).fill(TEST_PASSWORD)
    await button(page, 'Se connecter').click()
    await page.assertPath('/fr/dashboard')
  })

  test('loginAs ouvre une session dans le contexte', async ({ visit, browserContext }) => {
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)
    const page = await visit('/fr/dashboard')
    await page.assertPath('/fr/dashboard')
  })

  test('un mot de passe erroné affiche une erreur', async ({ visit }) => {
    const { owner } = await createOrganizationWithOwner()
    const page = await visit('/fr/login')
    await page.getByLabel('E-mail').fill(owner.email)
    await page.getByLabel('Mot de passe', { exact: true }).fill('mauvais')
    await button(page, 'Se connecter').click()
    await page.assertPath('/fr/login')
    await page.assertTextContains('body', 'Identifiants invalides')
  })
})
