import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import Category from '#models/category'
import Product from '#models/product'
import Supplier from '#models/supplier'
import { OrganizationFactory } from '#database/factories/organization_factory'
import SupplierCatalogueImporter from '#services/supplier_feed/supplier_catalogue_importer'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import {
  InMemorySupplierConnector,
  normalizedProduct,
  normalizedVariant,
} from '#tests/utils/supplier_feed'

/**
 * Lot 3 : les tailles des flux fournisseurs alimentent le filtre « Tailles
 * disponibles » des T-shirts (ligne validée des classeurs, rangée sous « plus
 * de filtres »). Les fiches passent par l'import réel, sans images.
 */
const TSHIRTS_SLUG = 'textile-t-shirts'

/** T-shirt du flux, une déclinaison par taille brute. */
function tshirt(externalId: string, name: string, sizes: string[]) {
  return normalizedProduct({
    externalId,
    name,
    categoryRaw: 'Textile > T-shirts',
    variants: sizes.map((sizeLabel) =>
      normalizedVariant({ sku: `${externalId}-${sizeLabel}`, colorLabel: 'Blanc', sizeLabel })
    ),
  })
}

test.group('Catalogue — filtre des tailles importées', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test('T-shirts, taille « M » : la taille simple et la taille double, retrouvées au rechargement', async ({
    visit,
    assert,
  }) => {
    const importer = await app.container.make(SupplierCatalogueImporter)
    await importer.import(
      new InMemorySupplierConnector([
        tshirt('TS-ORION', 'T-shirt Orion', ['S', 'M']),
        tshirt('TS-VEGA', 'T-shirt Vega', ['M/L']),
        tshirt('TS-LYRA', 'T-shirt Lyra', ['XL', '38']),
      ]),
      { limit: 200, locale: 'fr', dryRun: false, skipImages: true }
    )
    const category = await Category.findByOrFail('slug', TSHIRTS_SLUG)
    const imported = await Product.query().whereIn('externalId', ['TS-ORION', 'TS-VEGA', 'TS-LYRA'])
    assert.isTrue(imported.every((product) => product.categoryId === category.id))
    // Une fiche de flux n'est publique qu'une fois rattachée à une organisation (#337).
    const organization = await OrganizationFactory.apply('supplier').create()
    const supplier = await Supplier.findOrFail(imported[0].supplierId)
    await supplier.merge({ organizationId: organization.id }).save()

    const page = await visit(`/fr/products?categoryId=${category.id}`)
    const grid = page.getByTestId('catalogue-grid')
    await grid.getByText('T-shirt Lyra').waitFor({ state: 'visible' })

    // « Tailles disponibles » est rangé sous « plus de filtres ».
    await page.getByTestId('more-filters-toggle').click()
    const sizes = page.getByRole('group', { name: 'Tailles disponibles', exact: true })
    await sizes.getByLabel('M', { exact: true }).check()
    await grid.getByText('T-shirt Lyra').waitFor({ state: 'detached' })
    await grid.getByText('T-shirt Orion').waitFor({ state: 'visible' })
    await grid.getByText('T-shirt Vega').waitFor({ state: 'visible' })

    // Persistance : la case et les résultats survivent au rechargement.
    await page.reload()
    await waitForHydration(page)
    const reloaded = page.getByRole('group', { name: 'Tailles disponibles', exact: true })
    await reloaded.waitFor({ state: 'visible' })
    assert.isTrue(await reloaded.getByLabel('M', { exact: true }).isChecked())
    const reloadedGrid = page.getByTestId('catalogue-grid')
    await reloadedGrid.getByText('T-shirt Vega').waitFor({ state: 'visible' })
    assert.equal(await reloadedGrid.getByText('T-shirt Lyra').count(), 0)
  })
})
