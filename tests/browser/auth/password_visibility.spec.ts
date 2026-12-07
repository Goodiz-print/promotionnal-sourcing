import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { button, fillByLabel } from '#tests/browser/utils/pages'
import { TEST_PASSWORD } from '#database/factories/user_factory'
import { createOrganizationWithOwner } from '#tests/utils/organizations'

/** Bouton œil d'un champ mot de passe, repéré par l'id du champ qu'il pilote. */
function passwordToggle(page: Page, fieldId: string) {
  return page.locator(`button[aria-controls="${fieldId}"]`)
}

function passwordField(page: Page, fieldId: string) {
  return page.locator(`input#${fieldId}`)
}

test.group('Affichage du mot de passe saisi', (group) => {
  useBrowserApp(group)

  test('le bouton œil affiche puis masque la saisie sans la perdre', async ({ visit, assert }) => {
    const page = await visit('/fr/login')
    const field = passwordField(page, 'password')
    const toggle = passwordToggle(page, 'password')

    await fillByLabel(page, { 'Mot de passe': 'secret-visible' })
    assert.equal(await field.getAttribute('type'), 'password')
    assert.equal(await toggle.getAttribute('aria-label'), 'Afficher le mot de passe')

    await toggle.click()
    assert.equal(await field.getAttribute('type'), 'text')
    assert.equal(await field.inputValue(), 'secret-visible')
    assert.equal(await toggle.getAttribute('aria-label'), 'Masquer le mot de passe')

    await toggle.click()
    assert.equal(await field.getAttribute('type'), 'password')
    assert.equal(await field.inputValue(), 'secret-visible')
  })

  test('le bouton œil ne soumet pas le formulaire de connexion', async ({ visit }) => {
    const { owner } = await createOrganizationWithOwner()
    const page = await visit('/fr/login')

    await fillByLabel(page, { 'E-mail': owner.email, 'Mot de passe': TEST_PASSWORD })
    await passwordToggle(page, 'password').click()
    await page.assertPath('/fr/login')

    // Mot de passe affiché : la connexion fonctionne toujours.
    await button(page, 'Se connecter').click()
    await page.assertPath('/fr/dashboard')
  })

  test("à l'inscription, chaque champ mot de passe a son propre bouton", async ({
    visit,
    assert,
  }) => {
    const page = await visit('/fr/signup')

    await passwordToggle(page, 'passwordConfirmation').click()

    assert.equal(await passwordField(page, 'passwordConfirmation').getAttribute('type'), 'text')
    assert.equal(await passwordField(page, 'password').getAttribute('type'), 'password')
  })
})
