import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { button } from '#tests/browser/utils/pages'
import { waitForHydration } from '#tests/browser/utils/hydration'

/** Requêtes du navigateur vers le dictionnaire versionné (`/i18n/:locale/:version`). */
function recordDictionaryRequests(page: Page): string[] {
  const paths: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/i18n/')) paths.push(pathname)
  })
  return paths
}

/** Avertissements d'hydratation de Vue (rendu client différent du SSR). */
function recordHydrationWarnings(page: Page): string[] {
  const warnings: string[] = []
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) warnings.push(message.text())
  })
  return warnings
}

/** URL de la route du dictionnaire (et non les modules Vite `/inertia/i18n/…`). */
function isDictionaryUrl(url: URL): boolean {
  return url.pathname.startsWith('/i18n/')
}

/** Choisit une langue dans le sélecteur du layout d'authentification. */
async function switchLanguage(page: Page, current: string, language: string): Promise<void> {
  await button(page, current).click()
  await page.getByRole('option', { name: language }).click()
}

/**
 * #330 : le dictionnaire n'est plus dans le HTML ni dans chaque réponse Inertia.
 * Le navigateur le charge une fois, le garde entre les navigations, et reçoit le
 * nouveau au changement de langue.
 */
test.group('Traductions — changement de langue après navigation', (group) => {
  useBrowserApp(group, { seed: 'none' })

  test('les textes suivent la langue choisie, après navigation et rechargement', async ({
    visit,
  }) => {
    const page = await visit('/fr/login')
    await page.assertTextContains('h1', 'Connexion')

    // Navigation Inertia (sans rechargement) : le dictionnaire français reste en place.
    await page.getByRole('link', { name: 'Mot de passe oublié ?' }).click()
    await page.assertPath('/fr/password/forgot')
    await page.assertTextContains('h1', 'Mot de passe oublié')

    // Changement de langue : le serveur renvoie le dictionnaire anglais.
    await switchLanguage(page, 'Langue', 'English')
    await page.assertPath('/en/password/forgot')
    await page.assertTextContains('h1', 'Forgot your password?')
    await page.assertExists(page.getByRole('button', { name: 'Send the link' }))

    // Nouvelle navigation Inertia : le dictionnaire anglais est conservé.
    await page.getByRole('link', { name: 'Back to login' }).click()
    await page.assertPath('/en/login')
    await page.assertTextContains('h1', 'Login')

    // Rechargement complet : la page relit le dictionnaire anglais à son URL.
    await page.reload()
    await waitForHydration(page)
    await page.assertPath('/en/login')
    await page.assertTextContains('h1', 'Login')
    await page.assertExists(page.getByRole('link', { name: 'Forgot your password?' }))

    // Retour au français depuis l'anglais : le dictionnaire suit dans l'autre sens.
    await switchLanguage(page, 'Language', 'Français')
    await page.assertPath('/fr/login')
    await page.assertTextContains('h1', 'Connexion')
  })

  test('dictionnaire chargé une fois par document, hydratation identique au SSR', async ({
    visit,
    assert,
  }) => {
    const page = await visit('/fr/login')
    const requests = recordDictionaryRequests(page)
    const hydrationWarnings = recordHydrationWarnings(page)

    await page.getByRole('link', { name: 'Mot de passe oublié ?' }).click()
    await page.assertPath('/fr/password/forgot')
    await page.assertTextContains('h1', 'Mot de passe oublié')
    assert.deepEqual(requests, [])

    await page.reload()
    await waitForHydration(page)
    await page.assertTextContains('h1', 'Mot de passe oublié')
    assert.lengthOf(requests, 1)
    assert.match(requests[0], /^\/i18n\/fr\/[a-f0-9]{16}$/)
    // Le dictionnaire chargé à part produit le même rendu que le SSR.
    assert.deepEqual(hydrationWarnings, [])
  })

  test('dictionnaire indisponible au chargement : les textes reviennent après montage', async ({
    browserContext,
    visit,
  }) => {
    // Les deux essais du navigateur échouent ; le rechargement partiel Inertia
    // (prop `translations`) passe par la page, pas par cette route.
    await browserContext.route(isDictionaryUrl, (route) => route.abort())
    const page = await visit('/fr/login')

    await page.assertTextContains('h1', 'Connexion')
    await page.assertExists(page.getByRole('button', { name: 'Se connecter' }))
  })

  test('version périmée : un seul rechargement du document, puis textes à jour', async ({
    browserContext,
    visit,
    assert,
  }) => {
    // Simule un déploiement entre le HTML et le dictionnaire : la première requête
    // est redirigée vers la version « courante » (même URL, autre adresse).
    let redirected = false
    await browserContext.route(isDictionaryUrl, (route) => {
      if (redirected) return route.continue()
      redirected = true
      return route.fulfill({ status: 302, headers: { location: `${route.request().url()}?v=new` } })
    })
    const documents: string[] = []
    browserContext.on('request', (request) => {
      if (request.resourceType() === 'document') documents.push(request.url())
    })

    const page = await visit('/fr/login')
    await page.assertTextContains('h1', 'Connexion')
    assert.lengthOf(documents, 2)
  })
})
