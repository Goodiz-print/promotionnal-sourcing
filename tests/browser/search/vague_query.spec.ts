import { test } from '@japa/runner'
import type { Page } from 'playwright'
import Product from '#models/product'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { seededDevUser } from '#tests/utils/organizations'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { rawInterpretation, useFakeInterpreter } from '#tests/utils/fake_search_query_interpreter'

const SEARCH_LABEL = 'Rechercher un produit'
const PHRASE = 'cadeau pour un salon écolo'
const EXPANDED = 'tote bag, gourde, carnet'

function searchField(page: Page) {
  return page.getByRole('combobox', { name: SEARCH_LABEL })
}

const param = (page: Page, name: string) => new URL(page.url()).searchParams.get(name)

/**
 * Demande vague (lot 3 de la recherche) : une phrase qui ne nomme aucun produit
 * est remplacée par des produits proposés ; le catalogue l'annonce et permet de
 * revenir à la phrase d'origine. Seed `full` ; moteur de recherche et modèle
 * d'interprétation factices (aucun appel réseau).
 */
test.group('Recherche — demande vague élargie', (group) => {
  useBrowserApp(group, { seed: 'full' })
  const fake = useFakeInterpreter(group)

  let handle: FakeEngineHandle
  group.each.setup(async () => {
    const product = await Product.findByOrFail('slug', 'gourde-sport-tritan')
    handle = installFakeEngine(true)
    handle.engine.hits = { ids: [product.id], total: 1 }
    fake.interpreter.response = rawInterpretation({
      ecoOnly: true,
      suggestedTerms: ['tote bag', 'gourde', 'carnet'],
    })
    return () => handle.restore()
  })

  test('la phrase devient des produits proposés, annoncés, et on peut y revenir', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/dashboard')

    await searchField(page).fill(PHRASE)
    await searchField(page).press('Enter')

    // Le serveur interprète puis redirige : les produits proposés sont le terme
    // cherché, la phrase d'origine reste dans l'URL.
    await page.waitForURL((url) => url.searchParams.get('expandedFrom') === PHRASE)
    await page.assertPath('/fr/products')
    assert.equal(param(page, 'search'), EXPANDED)
    assert.equal(param(page, 'ecoOnly'), 'true')
    assert.isNull(param(page, 'interpret'))

    const notice = page.getByTestId('search-expansion')
    await notice.getByText(`Recherche élargie à : ${EXPANDED}.`).waitFor({ state: 'visible' })
    assert.equal(await searchField(page).inputValue(), EXPANDED)
    await page.getByTestId('catalogue-count').getByText('1 produit').waitFor({ state: 'visible' })
    assert.equal(handle.engine.requests.at(-1)?.query, EXPANDED)
    assert.lengthOf(fake.interpreter.calls, 1)

    // Persistance : après rechargement complet, l'annonce est toujours là, sans
    // nouvel appel au modèle.
    await page.reload()
    await waitForHydration(page)
    await notice.getByText(`Recherche élargie à : ${EXPANDED}.`).waitFor({ state: 'visible' })
    assert.equal(param(page, 'expandedFrom'), PHRASE)
    assert.lengthOf(fake.interpreter.calls, 1)

    // Retour à la phrase d'origine : elle redevient le terme cherché, tel quel.
    await notice.getByRole('button', { name: `Revenir à « ${PHRASE} »` }).click()
    await page.waitForURL((url) => url.searchParams.get('search') === PHRASE)
    await notice.waitFor({ state: 'detached' })
    assert.isNull(param(page, 'expandedFrom'))
    assert.equal(param(page, 'ecoOnly'), 'true')
    assert.equal(await searchField(page).inputValue(), PHRASE)
    assert.equal(handle.engine.requests.at(-1)?.query, PHRASE)
    assert.lengthOf(fake.interpreter.calls, 1)

    // Persistance du retour : rien ne ramène la recherche élargie au rechargement.
    await page.reload()
    await waitForHydration(page)
    assert.equal(param(page, 'search'), PHRASE)
    assert.equal(await page.getByTestId('search-expansion').count(), 0)
  })

  test('saisir un autre terme fait disparaître l’annonce', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const query = new URLSearchParams({ search: EXPANDED, expandedFrom: PHRASE })
    const page = await visit(`/fr/products?${query}`)
    await page.getByTestId('search-expansion').waitFor({ state: 'visible' })

    await searchField(page).fill('gourde')
    await page.waitForURL((url) => url.searchParams.get('search') === 'gourde')

    await page.getByTestId('search-expansion').waitFor({ state: 'detached' })
    assert.isNull(param(page, 'expandedFrom'))
  })
})
