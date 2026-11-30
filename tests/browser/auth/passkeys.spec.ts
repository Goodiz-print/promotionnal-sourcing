import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button } from '#tests/browser/utils/pages'
import { enableVirtualAuthenticator } from '#tests/browser/utils/auth'
import { createOrganizationWithOwner } from '#tests/utils/organizations'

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
 */

test.group('Passkeys', (group) => {
  useBrowserApp(group)

  test('devrait enregistrer une passkey depuis la page compte puis se connecter sans mot de passe', async ({
    visit,
    browserContext,
  }) => {
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)

    // Ouvrir la page compte avec l'authentificateur virtuel CDP actif
    const page = await visit('/fr/account')

    // Activer l'authentificateur virtuel CDP sur cette page
    const cdp = await browserContext.newCDPSession(page)
    const authenticatorId = await enableVirtualAuthenticator(cdp)

    // La section passkeys doit apparaître (supported = true après montage Vue)
    await page.waitForSelector('text=Ajouter une passkey')

    // Remplir le nom et enregistrer
    const passkeyNameField = page.getByLabel('Nom de la passkey', { exact: true })
    await passkeyNameField.clear()
    await passkeyNameField.fill('Appareil test')
    await button(page, 'Ajouter une passkey').click()

    await assertToast(page, 'Passkey ajoutée')

    // Déconnexion via le menu utilisateur
    await page.getByRole('button', { name: 'Menu utilisateur' }).click()
    await page.getByRole('button', { name: 'Déconnexion' }).click()
    await page.waitForURL('**/fr/login')

    // Réactiver l'authentificateur virtuel sur la même page après navigation.
    // Chromium n'autorise qu'un seul authentificateur `internal` par contexte ;
    // on réutilise celui créé plus haut en passant son ID.
    const cdp2 = await browserContext.newCDPSession(page)
    await enableVirtualAuthenticator(cdp2, authenticatorId)

    // Cliquer sur "Se connecter avec une passkey"
    await button(page, 'Se connecter avec une passkey').click()

    // Atterrit sur le tableau de bord
    await page.waitForURL('**/fr/dashboard')
  })
})
