import { test } from '@japa/runner'
import Category from '#models/category'
import Product from '#models/product'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { seededDevUser } from '#tests/utils/organizations'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'

/**
 * Recherche sans résultat (lot 2) : au lieu d'une page vide, le catalogue propose
 * de relâcher un filtre, des catégories et des produits proches. Seed `full` ;
 * moteur de recherche factice dont la réponse dépend du filtre demandé.
 */
test.group('Recherche sans résultat', (group) => {
  useBrowserApp(group, { seed: 'full' })

  let handle: FakeEngineHandle
  let productId: number
  group.each.setup(async () => {
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    productId = product.id
    handle = installFakeEngine(true)
    return () => handle.restore()
  })

  test('relâcher un filtre en un clic retrouve des produits', async ({
    visit,
    assert,
    browserContext,
  }) => {
    // Rien tant que le plafond de prix est posé ; un crayon sans lui.
    handle.engine.respond = ({ filter }) =>
      filter.priceMax ? { ids: [], total: 0 } : { ids: [productId], total: 1 }
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/products?search=crayon&priceMax=1&sort=price_asc')

    const empty = page.getByTestId('search-empty-state')
    await empty.getByText('Aucun produit pour « crayon »').waitFor({ state: 'visible' })
    assert.equal(await page.locator('article').count(), 0)

    await empty.getByRole('link', { name: 'Sans « Prix max. 1 € » (1 produit)' }).click()

    await page.waitForURL((url) => !url.searchParams.has('priceMax'))
    await page.locator('article').first().waitFor({ state: 'visible' })
    await page.getByTestId('catalogue-count').getByText('1 produit').waitFor({ state: 'visible' })
    // Le terme et le tri sont conservés ; la pastille du filtre a disparu.
    const url = new URL(page.url())
    assert.equal(url.searchParams.get('search'), 'crayon')
    assert.equal(url.searchParams.get('sort'), 'price_asc')
    assert.equal(await page.getByTestId('search-chips').count(), 0)
    assert.equal(await empty.count(), 0)

    // Persistance : la recherche élargie survit au rechargement complet.
    await page.reload()
    await waitForHydration(page)
    await page.locator('article').first().waitFor({ state: 'visible' })
    assert.equal(await page.getByTestId('search-empty-state').count(), 0)
  })

  test('relâcher une valeur d’un filtre à plusieurs valeurs (provenance)', async ({
    visit,
    assert,
    browserContext,
  }) => {
    // Rien tant que « hors Europe » est demandé ; un crayon pour la France seule.
    handle.engine.respond = ({ filter }) =>
      filter.originZones?.includes('other') ? { ids: [], total: 0 } : { ids: [productId], total: 1 }
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    // Forme que la colonne de filtres (visite Inertia) donne aux listes.
    const page = await visit('/fr/products?search=crayon&originZones[]=france&originZones[]=other')

    const empty = page.getByTestId('search-empty-state')
    await empty.getByRole('link', { name: 'Sans « Fabriqué hors Europe » (1 produit)' }).click()

    await page.locator('article').first().waitFor({ state: 'visible' })
    assert.deepEqual(handle.engine.requests.at(-1)?.filter.originZones, ['france'])

    // Persistance : seule la France reste demandée après rechargement.
    await page.reload()
    await waitForHydration(page)
    await page.locator('article').first().waitFor({ state: 'visible' })
    assert.equal(await page.getByTestId('search-chips').getByRole('listitem').count(), 1)
    await page.getByTestId('search-chips').getByText('Fabriqué en France').waitFor()
  })

  test('une catégorie suggérée ouvre le catalogue sur cette catégorie', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const category = await Category.query()
      .where('slug', 'crayon')
      .preload('translations')
      .firstOrFail()
    const name = category.translations.find((translation) => translation.locale === 'fr')!.name
    handle.engine.respond = ({ filter }) =>
      filter.categoryIds?.length ? { ids: [productId], total: 1 } : { ids: [], total: 0 }
    handle.engine.distribution = { categoryId: { [category.id]: 3 } }
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/products?search=crayon&ecoOnly=true')

    const suggested = page.getByTestId('search-suggested-categories')
    await suggested.getByRole('link', { name: `${name} 3` }).click()

    await page.waitForURL((url) => url.searchParams.get('categoryId') === String(category.id))
    await page.locator('article').first().waitFor({ state: 'visible' })
    // Le terme est gardé, les autres filtres laissés de côté.
    const url = new URL(page.url())
    assert.equal(url.searchParams.get('search'), 'crayon')
    assert.isFalse(url.searchParams.has('ecoOnly'))

    // Persistance : la catégorie choisie reste sélectionnée après rechargement.
    await page.reload()
    await waitForHydration(page)
    await page.getByTestId('search-chips').getByText(name).waitFor({ state: 'visible' })
  })

  test('les produits proches remplacent une page vide et mènent à la fiche', async ({
    visit,
    assert,
    browserContext,
  }) => {
    // Le seuil de pertinence écarte tout ; sans seuil, un crayon remonte.
    handle.engine.respond = (request) =>
      request.rankingScoreThreshold ? { ids: [], total: 0 } : { ids: [productId], total: 1 }
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/products?search=craion')

    await page
      .getByTestId('search-empty-state')
      .getByText('Aucun produit pour « craion »')
      .waitFor({ state: 'visible' })
    const nearby = page.getByTestId('nearby-products')
    await nearby.getByRole('heading', { name: 'Produits proches' }).waitFor({ state: 'visible' })
    assert.equal(await nearby.locator('article').count(), 1)
    // Rien à relâcher : aucun filtre n'est posé.
    assert.equal(await page.getByTestId('search-relaxations').count(), 0)

    await nearby.getByRole('link').first().click()
    await page.waitForURL((url) => url.pathname === '/fr/products/crayon-hb-bleu')
  })

  test('aucune piste : le message seul, sans section vide', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/products?search=zzzzz')

    await page
      .getByTestId('search-empty-state')
      .getByText('Aucun produit pour « zzzzz »')
      .waitFor({ state: 'visible' })
    assert.equal(await page.getByTestId('nearby-products').count(), 0)
    assert.equal(await page.getByTestId('search-relaxations').count(), 0)
    assert.equal(await page.getByTestId('search-suggested-categories').count(), 0)
  })
})
