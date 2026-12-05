import { test } from '@japa/runner'
import type { Page } from 'playwright'
import Product from '#models/product'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { seededDevUser } from '#tests/utils/organizations'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'

const SEARCH_LABEL = 'Rechercher un produit'

/** Champ de la barre de recherche actuellement visible (barre du haut ou plein écran). */
function searchField(page: Page) {
  return page.getByRole('combobox', { name: SEARCH_LABEL })
}

function waitForSearch(page: Page, term: string | null) {
  return page.waitForURL((url) => url.searchParams.get('search') === term)
}

/**
 * Barre de recherche globale : aperçu hors catalogue, résultats pendant la
 * frappe sur le catalogue, tri, et parcours mobile (recherche plein écran,
 * filtres en tiroir). Seed `full` ; moteur de recherche factice qui renvoie le
 * produit `crayon-hb-bleu`.
 */
test.group('Barre de recherche globale', (group) => {
  useBrowserApp(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(async () => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    handle = installFakeEngine(true)
    handle.engine.hits = { ids: [product.id], total: 1 }
    return () => handle.restore()
  })

  test("hors catalogue : l'aperçu propose le produit, Entrée ouvre le catalogue", async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/dashboard')

    await searchField(page).fill('crayon')
    const preview = page.getByTestId('search-preview')
    await preview.getByRole('option').first().waitFor({ state: 'visible' })
    assert.equal(await preview.getByRole('option').count(), 1)
    await preview.getByText('Voir tous les résultats (1)').waitFor({ state: 'visible' })
    // L'aperçu n'a pas quitté la page.
    await page.assertPath('/fr/dashboard')

    await searchField(page).press('Enter')
    await waitForSearch(page, 'crayon')
    await page.assertPath('/fr/products')
    await page.locator('article').first().waitFor({ state: 'visible' })

    // Persistance : après rechargement complet, la barre reprend le terme de l'URL.
    await page.reload()
    await waitForHydration(page)
    assert.equal(await searchField(page).inputValue(), 'crayon')
  })

  test("hors catalogue : choisir un produit de l'aperçu ouvre sa fiche", async ({
    visit,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/dashboard')

    await searchField(page).fill('crayon')
    await page.getByTestId('search-preview').getByRole('option').first().click()

    await page.waitForURL((url) => url.pathname === '/fr/products/crayon-hb-bleu')
  })

  test('sur le catalogue : la grille suit la frappe, le tri est conservé', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/products')

    await searchField(page).fill('crayon')
    await waitForSearch(page, 'crayon')
    await page.getByTestId('catalogue-count').getByText('1 produit').waitFor({ state: 'visible' })
    // Pas d'aperçu sur le catalogue : la grille tient lieu de résultats.
    assert.equal(await page.getByTestId('search-preview').count(), 0)
    assert.equal(handle.engine.requests.at(-1)?.query, 'crayon')

    await page.getByLabel('Trier par').selectOption('price_asc')
    await page.waitForURL((url) => url.searchParams.get('sort') === 'price_asc')
    assert.equal(new URL(page.url()).searchParams.get('search'), 'crayon')
    assert.equal(handle.engine.requests.at(-1)?.sort, 'price_asc')

    // Persistance : terme et tri survivent au rechargement complet.
    await page.reload()
    await waitForHydration(page)
    assert.equal(await searchField(page).inputValue(), 'crayon')
    assert.equal(await page.getByLabel('Trier par').inputValue(), 'price_asc')

    // Effacer le champ retire le terme sans perdre le tri.
    await page.getByRole('button', { name: 'Effacer la recherche' }).click()
    await waitForSearch(page, null)
    assert.equal(new URL(page.url()).searchParams.get('sort'), 'price_asc')
  })

  test('le tri « Prix décroissant » est transmis au moteur et survit au rechargement', async ({
    visit,
    assert,
  }) => {
    const page = await visit('/fr/products?search=crayon')

    await page.getByLabel('Trier par').selectOption({ label: 'Prix décroissant' })
    await page.waitForURL((url) => url.searchParams.get('sort') === 'price_desc')
    assert.equal(handle.engine.requests.at(-1)?.sort, 'price_desc')

    await page.reload()
    await waitForHydration(page)
    assert.equal(await page.getByLabel('Trier par').inputValue(), 'price_desc')
  })

  test('mobile : recherche plein écran puis filtres en tiroir', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/dashboard')
    await page.setViewportSize({ width: 390, height: 800 })

    await page.getByRole('button', { name: 'Ouvrir la recherche' }).click()
    const overlay = page.getByTestId('search-overlay')
    await overlay.waitFor({ state: 'visible' })
    // Fermé sans chercher, le plein écran rend le focus à la loupe qui l'a ouvert.
    await page.getByRole('button', { name: 'Fermer la recherche' }).click()
    await overlay.waitFor({ state: 'detached' })
    await page.locator('button[aria-haspopup="dialog"]:focus').waitFor()

    await page.getByRole('button', { name: 'Ouvrir la recherche' }).click()
    await overlay.waitFor({ state: 'visible' })
    await searchField(page).fill('crayon')
    await overlay.getByRole('option').first().waitFor({ state: 'visible' })
    await searchField(page).press('Enter')

    await waitForSearch(page, 'crayon')
    await page.assertPath('/fr/products')
    await overlay.waitFor({ state: 'detached' })

    // Sur le catalogue aussi, le plein écran (qui masque la grille) montre l'aperçu.
    await page.getByRole('button', { name: 'Ouvrir la recherche' }).click()
    await searchField(page).fill('crayon hb')
    await overlay.getByRole('option').first().waitFor({ state: 'visible' })
    await searchField(page).press('Enter')
    await waitForSearch(page, 'crayon hb')
    await overlay.waitFor({ state: 'detached' })

    // Filtres : rangés dans un tiroir, ouvert par le bouton « Filtres ».
    const madeInEurope = page.getByLabel('Fabriqué en Europe', { exact: true })
    assert.isFalse(await madeInEurope.isVisible())
    await page.getByTestId('catalogue-open-filters').click()
    await page.getByRole('dialog', { name: 'Filtres' }).waitFor({ state: 'visible' })
    // Le focus entre dans le tiroir : le clavier n'atteint plus la page derrière.
    await page.locator('[role="dialog"] :focus').waitFor({ state: 'attached' })
    await madeInEurope.check()
    await page.waitForURL((url) => url.searchParams.get('madeInEurope') === 'true')
    // Le terme cherché n'est pas perdu en posant un filtre.
    assert.equal(new URL(page.url()).searchParams.get('search'), 'crayon hb')

    await page.getByRole('button', { name: 'Fermer les filtres' }).click()
    // Fermé, le tiroir rend le focus au bouton qui l'a ouvert.
    await page.locator('[data-testid="catalogue-open-filters"]:focus').waitFor()
    await page.getByTestId('catalogue-open-filters').getByText('Filtres (1)').waitFor()

    // Persistance : le filtre posé depuis le tiroir survit au rechargement.
    await page.reload()
    await waitForHydration(page)
    await page.getByTestId('catalogue-open-filters').getByText('Filtres (1)').waitFor()
  })

  test("page d'accueil : la recherche ouvre le catalogue avec le terme", async ({ visit }) => {
    const page = await visit('/fr')

    const field = page.getByTestId('discover-section').getByRole('combobox', { name: SEARCH_LABEL })
    await field.fill('crayon')
    await page.getByTestId('discover-section').getByRole('button', { name: 'Rechercher' }).click()

    await waitForSearch(page, 'crayon')
    await page.assertPath('/fr/products')
  })
})
