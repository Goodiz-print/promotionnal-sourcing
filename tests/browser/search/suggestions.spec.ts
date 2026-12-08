import { test } from '@japa/runner'
import type { Page } from 'playwright'
import db from '@adonisjs/lucid/services/db'
import Product from '#models/product'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { seededDevUser } from '#tests/utils/organizations'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'

const SEARCH_LABEL = 'Rechercher un produit'

function searchField(page: Page) {
  return page.getByRole('combobox', { name: SEARCH_LABEL })
}

/** Termes proposés dans un groupe de suggestions (`recent` ou `popular`). */
async function suggested(page: Page, group: 'recent' | 'popular'): Promise<string[]> {
  const options = page.getByTestId(`search-suggestions-${group}`).getByRole('option')
  // Le groupe n'est rendu qu'une fois rempli : les populaires (et les récentes
  // d'un connecté) arrivent par une requête après l'ouverture du panneau.
  await options.first().waitFor()
  const texts = await options.allInnerTexts()
  return texts.map((text) => text.trim())
}

/** Ouvre la barre vide : les suggestions se chargent au focus. */
async function openEmptyBar(page: Page) {
  await searchField(page).fill('')
  await searchField(page).focus()
  await page.getByTestId('search-suggestions').waitFor({ state: 'visible' })
}

/**
 * Recherches récentes et populaires (lot 2), affichées à l'ouverture de la barre
 * vide. Seed `full` ; moteur de recherche factice ; recherches populaires posées
 * dans l'agrégat `popular_searches`.
 */
test.group('Recherches récentes et populaires', (group) => {
  useBrowserApp(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(async () => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    handle = installFakeEngine(true)
    handle.engine.hits = { ids: [product.id], total: 1 }
    await db.table('popular_searches').multiInsert([
      { locale: 'fr', query: 'gourde inox', sessions_count: 12, computed_at: new Date() },
      { locale: 'fr', query: 'tote bag', sessions_count: 7, computed_at: new Date() },
      { locale: 'en', query: 'water bottle', sessions_count: 30, computed_at: new Date() },
    ])
    return () => handle.restore()
  })

  test('anonyme : la recherche validée est gardée par le navigateur, puis effaçable', async ({
    visit,
    assert,
  }) => {
    const page = await visit('/fr/products')

    // Barre vide : seules les recherches populaires de la langue sont proposées.
    await openEmptyBar(page)
    assert.deepEqual(await suggested(page, 'popular'), ['gourde inox', 'tote bag'])
    assert.equal(await page.getByTestId('search-suggestions-recent').count(), 0)

    await searchField(page).fill('crayon')
    await searchField(page).press('Enter')
    await page.waitForURL((url) => url.searchParams.get('search') === 'crayon')

    // Persistance : après rechargement complet, le navigateur a gardé la recherche.
    await page.reload()
    await waitForHydration(page)
    await openEmptyBar(page)
    assert.deepEqual(await suggested(page, 'recent'), ['crayon'])
    assert.deepEqual(await suggested(page, 'popular'), ['gourde inox', 'tote bag'])
    // Rien n'a été rattaché à un compte.
    const events = await db.from('search_events').whereNotNull('user_id')
    assert.lengthOf(events, 0)

    // « Effacer » vide les récentes, et elles ne reviennent pas au rechargement.
    await page
      .getByTestId('search-suggestions-recent')
      .getByRole('button', { name: 'Effacer' })
      .click()
    await page.getByTestId('search-suggestions-recent').waitFor({ state: 'detached' })
    await page.reload()
    await waitForHydration(page)
    await openEmptyBar(page)
    assert.equal(await page.getByTestId('search-suggestions-recent').count(), 0)
  })

  test('choisir une recherche populaire la lance dans le catalogue', async ({ visit, assert }) => {
    const page = await visit('/fr/products')

    await openEmptyBar(page)
    await page.getByTestId('search-suggestions-popular').getByText('tote bag').click()

    await page.waitForURL((url) => url.searchParams.get('search') === 'tote bag')
    assert.equal(await searchField(page).inputValue(), 'tote bag')
    assert.equal(handle.engine.requests.at(-1)?.query, 'tote bag')
  })

  test('au clavier : flèche bas puis Entrée cherche la première suggestion', async ({ visit }) => {
    const page = await visit('/fr/products')

    await openEmptyBar(page)
    await searchField(page).press('ArrowDown')
    await page.getByRole('option', { name: 'gourde inox', selected: true }).waitFor()
    await searchField(page).press('Enter')

    await page.waitForURL((url) => url.searchParams.get('search') === 'gourde inox')
  })

  test('connecté : les récentes viennent du journal du compte et le suivent', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const user = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(user)
    const page = await visit('/fr/dashboard')

    await searchField(page).fill('crayon')
    await searchField(page).press('Enter')
    await page.waitForURL((url) => url.searchParams.get('search') === 'crayon')
    await page.getByTestId('catalogue-count').getByText('1 produit').waitFor({ state: 'visible' })

    // Persistance : la recherche est écrite au journal, rattachée au compte.
    const events = await db.from('search_events').where('user_id', user.id)
    assert.deepEqual(
      events.map((event) => event.query),
      ['crayon']
    )

    // Sur une autre page, après rechargement : la barre vide la propose, sans « Effacer ».
    const dashboard = await visit('/fr/dashboard')
    await openEmptyBar(dashboard)
    assert.deepEqual(await suggested(dashboard, 'recent'), ['crayon'])
    assert.equal(await dashboard.getByRole('button', { name: 'Effacer', exact: true }).count(), 0)
    // Évalué dans le navigateur (chaîne : le tsconfig serveur n'a pas la lib DOM).
    // Rien dans le navigateur : sur un poste partagé, la déconnexion ne laisse pas de trace.
    assert.isNull(await dashboard.evaluate("window.localStorage.getItem('search:recent')"))
  })
})
