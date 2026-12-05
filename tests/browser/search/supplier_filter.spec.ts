import { test } from '@japa/runner'
import Product from '#models/product'
import Supplier from '#models/supplier'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { SUPPLIER_FACET_FIELD } from '#shared/types/search'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'

/**
 * Filtre « Fournisseur » du catalogue : facette à compteurs, pastille dans la
 * barre de recherche, persistance dans l'URL. Seed `full` (EuroGoods, Nordic
 * Promo, Iberia Gifts) ; le moteur factice ne fournit que les compteurs, la
 * navigation sans terme est servie par PostgreSQL.
 */
test.group('Catalogue — filtre fournisseur', (group) => {
  useBrowserApp(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(async () => {
    const suppliers = await Supplier.query().withCount('products')
    handle = installFakeEngine(true)
    handle.engine.distribution = {
      [SUPPLIER_FACET_FIELD]: Object.fromEntries(
        suppliers.map((supplier) => [supplier.id, Number(supplier.$extras.products_count)])
      ),
    }
    return () => handle.restore()
  })

  test('cocher un fournisseur filtre la grille, pose une pastille et survit au rechargement', async ({
    visit,
    assert,
  }) => {
    const nordic = await Supplier.findByOrFail('slug', 'nordic-promo')
    const expected = await Product.query().where('supplierId', nordic.id).where('isActive', true)
    const all = await Product.query().where('isActive', true)
    assert.isBelow(expected.length, all.length)
    const page = await visit('/fr/products')

    await page.getByRole('button', { name: 'Fournisseur', exact: true }).click()
    await page.getByRole('group', { name: 'Fournisseur' }).getByLabel('Nordic Promo').check()
    await page.waitForURL((url) => url.search.includes('supplierIds'))

    const count = `${expected.length} produit${expected.length > 1 ? 's' : ''}`
    await page.getByTestId('catalogue-count').getByText(count).waitFor({ state: 'visible' })
    const chip = page.getByTestId('search-chips').getByRole('listitem')
    assert.deepEqual(await chip.allInnerTexts(), ['Nordic Promo'])

    // Persistance : le filtre est dans l'URL, la case reste cochée après rechargement.
    await page.reload()
    await waitForHydration(page)
    const checkbox = page.getByRole('group', { name: 'Fournisseur' }).getByLabel('Nordic Promo')
    assert.isTrue(await checkbox.isChecked())
    await page.getByTestId('catalogue-count').getByText(count).waitFor({ state: 'visible' })

    // Retirer la pastille retire le filtre : tout le catalogue revient.
    await page.getByRole('button', { name: 'Retirer le filtre « Nordic Promo »' }).click()
    await page.waitForURL((url) => !url.search.includes('supplierIds'))
    await page
      .getByTestId('catalogue-count')
      .getByText(`${all.length} produits`)
      .waitFor({ state: 'visible' })
    assert.isFalse(await checkbox.isChecked())
  })

  test('liste longue : un fournisseur hors des premiers se trouve par la recherche', async ({
    visit,
    assert,
  }) => {
    const nordic = await Supplier.findByOrFail('slug', 'nordic-promo')
    // Huit fiches publiées plus fournies que les fournisseurs du seed.
    const organizationId = nordic.organizationId!
    const crowd = await SupplierFactory.merge(
      Array.from({ length: 8 }, (_, index) => ({ organizationId, slug: `grossiste-${index + 1}` }))
    ).createMany(8)
    const distribution = handle.engine.distribution as Record<string, Record<string, number>>
    crowd.forEach((supplier) => (distribution[SUPPLIER_FACET_FIELD][supplier.id] = 500))
    const page = await visit('/fr/products')

    await page.getByRole('button', { name: 'Fournisseur', exact: true }).click()
    const facet = page.getByRole('group', { name: 'Fournisseur' })
    await facet.getByLabel('grossiste-1').waitFor({ state: 'visible' })
    assert.equal(await facet.getByLabel('Nordic Promo').count(), 0)

    await facet.getByLabel('Rechercher un fournisseur').fill('nordic')
    await facet.getByLabel('Nordic Promo').check()
    await page.waitForURL((url) => url.search.includes('supplierIds'))

    // Persistance : coché, il reste affiché après rechargement, sans refaire la recherche.
    await page.reload()
    await waitForHydration(page)
    const checkbox = page.getByRole('group', { name: 'Fournisseur' }).getByLabel('Nordic Promo')
    assert.isTrue(await checkbox.isChecked())
  })
})
