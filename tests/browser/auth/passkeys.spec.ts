import { test } from '@japa/runner'
import Passkey from '#models/passkey'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button } from '#tests/browser/utils/pages'
import { disablePasskeyAutofill, enableVirtualAuthenticator } from '#tests/browser/utils/auth'
import { createOrganizationWithOwner } from '#tests/utils/organizations'
import type { BrowserContext, Page } from 'playwright'

/**
 * Tests de bout en bout des passkeys (WebAuthn).
 *
 * L'authentificateur virtuel est injecté via le protocole CDP de Chromium :
 * `WebAuthn.addVirtualAuthenticator` intercepte les appels navigateur de
 * `@simplewebauthn/browser` sans matériel physique.
 *
 * Variables d'environnement requises à l'exécution (dérivées automatiquement
 * de APP_URL quand PORT est passé dans l'environnement) :
 *   PASSKEY_RP_ID=localhost
 *   PASSKEY_ORIGIN=http://localhost:<PORT>
 *
 * L'authentificateur virtuel répond tout seul à la saisie automatique des
 * passkeys dès l'arrivée sur la page de login : le parcours par le bouton
 * désactive donc cette saisie (`disablePasskeyAutofill`).
 */

test.group('Passkeys', (group) => {
  useBrowserApp(group)

  /** Enregistre une passkey depuis « mon compte », puis se déconnecte. */
  async function registerPasskeyThenLogout(
    page: Page,
    browserContext: BrowserContext
  ): Promise<string> {
    const authenticatorId = await enableVirtualAuthenticator(
      await browserContext.newCDPSession(page)
    )
    // La section passkeys apparaît une fois le support WebAuthn détecté au montage.
    await page.waitForSelector('text=Ajouter une passkey')

    const passkeyNameField = page.getByLabel('Nom de la passkey', { exact: true })
    await passkeyNameField.clear()
    await passkeyNameField.fill('Appareil test')
    await button(page, 'Ajouter une passkey').click()
    await assertToast(page, 'Passkey ajoutée')

    await page.getByRole('button', { name: 'Menu utilisateur' }).click()
    await page.getByRole('button', { name: 'Déconnexion' }).click()
    return authenticatorId
  }

  test('devrait enregistrer une passkey puis se connecter avec le bouton', async ({
    assert,
    visit,
    browserContext,
  }) => {
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)
    await disablePasskeyAutofill(browserContext)

    const page = await visit('/fr/account')
    const authenticatorId = await registerPasskeyThenLogout(page, browserContext)
    await page.waitForURL('**/fr/login')

    // Chromium n'autorise qu'un authentificateur `internal` par contexte : la
    // nouvelle session CDP réutilise celui créé plus haut.
    await enableVirtualAuthenticator(await browserContext.newCDPSession(page), authenticatorId)

    // Le champ email reste la cible de la saisie automatique quand le navigateur la gère.
    const email = page.getByLabel('E-mail', { exact: true })
    assert.equal(await email.getAttribute('autocomplete'), 'username webauthn')

    await button(page, 'Se connecter avec une passkey').click()
    await page.waitForURL('**/fr/dashboard')
  })

  test('devrait connecter par la saisie automatique, sans cliquer sur le bouton', async ({
    assert,
    visit,
    browserContext,
  }) => {
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/account')
    await registerPasskeyThenLogout(page, browserContext)

    // Arrivé sur la page de login, le navigateur propose la passkey dans le
    // champ email ; l'authentificateur virtuel la choisit aussitôt.
    await page.waitForURL('**/fr/dashboard')

    const passkey = await Passkey.query().where('userId', owner.id).firstOrFail()
    assert.isNotNull(passkey.lastUsedAt)
  })
})
