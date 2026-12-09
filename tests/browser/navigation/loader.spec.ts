import { test } from '@japa/runner'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { createMember } from '#tests/utils/organizations'

/**
 * Loader de navigation (remplace la barre de progression Inertia) : pendant un
 * changement de page un peu long, le contenu est voilé sous un spinner et l'icône
 * du lien cliqué dans le menu devient un spinner. La requête de la page cible est
 * retenue par le test pour rendre la navigation lente à coup sûr.
 */
test.group('Navigation — loader', (group) => {
  useBrowserApp(group, { seed: 'roles' })

  test('voile le contenu et marque le lien cliqué tant que la page charge', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const organization = await OrganizationFactory.create()
    const owner = await createMember(organization, 'owner')
    await browserContext.loginAs(owner)

    const page = await visit('/fr/dashboard')
    await waitForHydration(page)

    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(
      (url) => url.pathname === '/fr/rfqs',
      async (route) => {
        await held
        await route.continue()
      }
    )

    const nav = page.getByRole('navigation', { name: 'Navigation principale' })
    const rfqsLink = nav.getByRole('link', { name: 'Mes demandes de devis' })
    await rfqsLink.click()

    const loader = page.getByTestId('navigation-loader')
    await loader.waitFor({ state: 'visible' })
    const statusText = await page.getByTestId('navigation-status').textContent()
    assert.equal(statusText?.trim(), 'Chargement de la page…')
    assert.equal(await rfqsLink.getAttribute('aria-busy'), 'true')
    assert.equal(await rfqsLink.getByTestId('nav-pending').count(), 1)
    assert.equal(await nav.getByTestId('nav-pending').count(), 1)

    release()
    await page.waitForURL((url) => url.pathname === '/fr/rfqs')
    await loader.waitFor({ state: 'detached' })
    assert.equal(await nav.getByTestId('nav-pending').count(), 0)
    assert.equal(await rfqsLink.getAttribute('aria-current'), 'page')

    // Rechargement complet : la page cible s'affiche sans loader résiduel.
    await page.unrouteAll()
    await page.reload()
    await waitForHydration(page)
    assert.equal(await loader.count(), 0)
    assert.equal(await rfqsLink.getAttribute('aria-current'), 'page')
  })

  test('garde le spinner et l’en-tête dans la fenêtre sur une page marketing défilée', async ({
    visit,
    assert,
  }) => {
    const page = await visit('/fr')
    await waitForHydration(page)
    await page.setViewportSize({ width: 1280, height: 800 })

    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route(
      (url) => url.pathname === '/fr/legal',
      async (route) => {
        await held
        await route.continue()
      }
    )

    // Lien du pied de page : la page est défilée tout en bas au moment du clic.
    await page.locator('footer a[href="/fr/legal"]').click()
    // Expression en chaîne : le tsconfig serveur n'a pas les types DOM (cf. utils/toasts.ts).
    const scrollY = (await page.evaluate('window.scrollY')) as number
    assert.isAbove(scrollY, 800)
    // `overflow-x-clip` (et non `hidden`) : l'en-tête collant reste aussi en haut.
    const header = await page.locator('header[data-nav]').boundingBox()
    assert.equal(Math.round(header?.y ?? -1), 0)

    const spinner = page.getByTestId('navigation-loader').locator(':scope > div')
    await spinner.waitFor({ state: 'visible' })
    const box = await spinner.boundingBox()
    assert.isNotNull(box)
    assert.isAtLeast(box!.y, 0)
    assert.isAtMost(box!.y + box!.height, 800)

    release()
    await page.waitForURL((url) => url.pathname === '/fr/legal')
    await page.getByTestId('navigation-loader').waitFor({ state: 'detached' })
  })
})
