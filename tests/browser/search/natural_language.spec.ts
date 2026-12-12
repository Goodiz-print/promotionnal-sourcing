import { test } from '@japa/runner'
import type { Page } from 'playwright'
import Category from '#models/category'
import Product from '#models/product'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { seededDevUser } from '#tests/utils/organizations'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { rawInterpretation, useFakeInterpreter } from '#tests/utils/fake_search_query_interpreter'

const SEARCH_LABEL = 'Rechercher un produit'
const PHRASE = 'crayon moins de 2 € fabriqué en Europe'

function searchField(page: Page) {
  return page.getByRole('combobox', { name: SEARCH_LABEL })
}

/** Textes des pastilles de filtres sous la barre de recherche. */
async function chipTexts(page: Page): Promise<string[]> {
  const texts = await page.getByTestId('search-chips').getByRole('listitem').allInnerTexts()
  return texts.map((text) => text.trim())
}

const param = (page: Page, name: string) => new URL(page.url()).searchParams.get(name)

/**
 * Recherche en langage naturel (lot 2) : une phrase validée est interprétée, ses
 * filtres apparaissent en pastilles retirables sous la barre. Seed `full` ; moteur
 * de recherche factice qui renvoie `crayon-hb-bleu` ; modèle d'interprétation
 * factice (aucun appel réseau).
 */
test.group('Recherche en langage naturel', (group) => {
  useBrowserApp(group, { seed: 'full' })
  const fake = useFakeInterpreter(group)

  let handle: FakeEngineHandle
  let category: { id: number; name: string }
  group.each.setup(async () => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    const crayon = await Category.query()
      .where('slug', 'crayon')
      .preload('translations')
      .firstOrFail()
    category = {
      id: crayon.id,
      name: crayon.translations.find((translation) => translation.locale === 'fr')!.name,
    }
    handle = installFakeEngine(true)
    handle.engine.hits = { ids: [product.id], total: 1 }
    fake.interpreter.response = rawInterpretation({
      term: 'crayon',
      categoryId: crayon.id,
      priceMax: 2,
      originZones: ['france', 'europe'],
    })
    return () => handle.restore()
  })

  test('une phrase validée devient un terme et des pastilles, retirables et persistantes', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/dashboard')

    await searchField(page).fill(PHRASE)
    await searchField(page).press('Enter')

    // Le serveur interprète puis redirige : l'URL porte le terme résiduel et les filtres.
    await page.waitForURL((url) => url.searchParams.get('priceMax') === '2')
    await page.assertPath('/fr/products')
    assert.equal(param(page, 'search'), 'crayon')
    assert.equal(param(page, 'categoryId'), String(category.id))
    assert.isNull(param(page, 'interpret'))

    await page.getByTestId('search-chips').waitFor({ state: 'visible' })
    assert.deepEqual(await chipTexts(page), [
      category.name,
      'Prix max. 2 €',
      'Fabriqué en France',
      'Fabriqué en Europe',
    ])
    assert.equal(await searchField(page).inputValue(), 'crayon')
    await page.getByTestId('catalogue-count').getByText('1 produit').waitFor({ state: 'visible' })
    assert.lengthOf(fake.interpreter.calls, 1)
    assert.equal(fake.interpreter.calls[0].query, PHRASE)

    // Retirer une pastille retire le filtre de l'URL, sans toucher aux autres.
    await page.getByRole('button', { name: 'Retirer le filtre « Prix max. 2 € »' }).click()
    await page.waitForURL((url) => !url.searchParams.has('priceMax'))
    await page.getByText('Prix max. 2 €').waitFor({ state: 'detached' })
    assert.equal(param(page, 'search'), 'crayon')
    assert.equal(param(page, 'categoryId'), String(category.id))
    assert.isUndefined(handle.engine.requests.at(-1)?.filter.priceMax ?? undefined)

    // Une pastille de liste (provenance) ne retire que sa valeur.
    await page.getByRole('button', { name: 'Retirer le filtre « Fabriqué en France »' }).click()
    await page.getByText('Fabriqué en France').waitFor({ state: 'detached' })
    assert.deepEqual(await chipTexts(page), [category.name, 'Fabriqué en Europe'])
    // « Europe » inclut la France dans le filtre du moteur.
    assert.deepEqual(handle.engine.requests.at(-1)?.filter.originZones, ['europe', 'france'])

    // Persistance : après rechargement complet, terme et pastilles restantes sont là.
    await page.reload()
    await waitForHydration(page)
    assert.deepEqual(await chipTexts(page), [category.name, 'Fabriqué en Europe'])
    assert.equal(await searchField(page).inputValue(), 'crayon')
    // Recharger ne réinterprète rien : l'URL ne demande plus d'interprétation.
    assert.lengthOf(fake.interpreter.calls, 1)
  })

  test('sur le catalogue : jamais pendant la frappe, seulement à la validation', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/products')

    await searchField(page).fill(PHRASE)
    // La pause de frappe lance la recherche simple : la phrase entière est le terme.
    await page.waitForURL((url) => url.searchParams.get('search') === PHRASE)
    assert.lengthOf(fake.interpreter.calls, 0)
    assert.equal(await page.getByTestId('search-chips').count(), 0)

    await searchField(page).press('Enter')
    await page.waitForURL((url) => url.searchParams.get('search') === 'crayon')
    await page.getByTestId('search-chips').waitFor({ state: 'visible' })
    assert.lengthOf(fake.interpreter.calls, 1)
    assert.equal(param(page, 'priceMax'), '2')
    assert.equal(await searchField(page).inputValue(), 'crayon')
  })

  test('modèle en panne : la recherche simple est servie, sans pastille', async ({
    visit,
    assert,
    browserContext,
  }) => {
    fake.interpreter.response = new Error('provider down')
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/dashboard')

    await searchField(page).fill(PHRASE)
    await searchField(page).press('Enter')

    await page.waitForURL(
      (url) => url.pathname === '/fr/products' && !url.searchParams.has('interpret')
    )
    assert.equal(param(page, 'search'), PHRASE)
    await page.getByTestId('catalogue-count').getByText('1 produit').waitFor({ state: 'visible' })
    assert.equal(await page.getByTestId('search-chips').count(), 0)
  })

  test('mobile : les pastilles restent visibles et retirables sous la barre', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/products?search=crayon&priceMax=2&ecoOnly=true')
    await page.setViewportSize({ width: 390, height: 800 })

    await page.getByTestId('search-chips').waitFor({ state: 'visible' })
    assert.deepEqual(await chipTexts(page), ['Prix max. 2 €', 'Éco-responsable'])

    await page.getByRole('button', { name: 'Retirer le filtre « Éco-responsable »' }).click()
    await page.waitForURL((url) => !url.searchParams.has('ecoOnly'))
    assert.equal(param(page, 'priceMax'), '2')

    // Persistance : le filtre retiré ne revient pas au rechargement.
    await page.reload()
    await waitForHydration(page)
    assert.deepEqual(await chipTexts(page), ['Prix max. 2 €'])
  })

  test('listes écrites par la colonne de filtres (`x[]=`) : pastilles retirables une à une', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    // Forme que la colonne de filtres (visite Inertia) donne aux listes.
    const page = await visit(
      '/fr/products?search=crayon&originZones[]=france&originZones[]=europe&ecoOnly=true'
    )

    await page.getByTestId('search-chips').waitFor({ state: 'visible' })
    assert.deepEqual(await chipTexts(page), [
      'Fabriqué en France',
      'Fabriqué en Europe',
      'Éco-responsable',
    ])

    await page.getByRole('button', { name: 'Retirer le filtre « Fabriqué en France »' }).click()
    await page
      .getByTestId('search-chips')
      .getByText('Fabriqué en France')
      .waitFor({ state: 'detached' })
    assert.deepEqual(await chipTexts(page), ['Fabriqué en Europe', 'Éco-responsable'])
    // « Europe » inclut la France dans le filtre du moteur.
    assert.deepEqual(handle.engine.requests.at(-1)?.filter.originZones, ['europe', 'france'])

    // Persistance : le filtre retiré ne revient pas au rechargement.
    await page.reload()
    await waitForHydration(page)
    assert.deepEqual(await chipTexts(page), ['Fabriqué en Europe', 'Éco-responsable'])
  })
})
