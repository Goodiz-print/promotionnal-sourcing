import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { CATALOGUE_PER_PAGE } from '#shared/types/product'

const PRODUCT_COUNT = 60

function gridCards(page: Page) {
  return page.getByTestId('catalogue-grid').locator(':scope > div')
}

/** Nombre de colonnes rendues : cartes alignées sur la première ligne (positions mesurées). */
async function gridColumns(page: Page): Promise<number> {
  const boxes = await Promise.all(
    Array.from({ length: 6 }, (_, index) => gridCards(page).nth(index).boundingBox())
  )
  return boxes.filter((box) => box?.y === boxes[0]?.y).length
}

/**
 * Taille de page du catalogue : `CATALOGUE_PER_PAGE` produits par page, grille
 * à 4 colonnes sur très grand écran, le reste en page 2 (persistant au
 * rechargement). Navigation sans terme : servie par PostgreSQL.
 */
test.group('Catalogue — produits par page', (group) => {
  useBrowserApp(group)

  test('affiche 48 produits sur 4 colonnes, la suite en page 2', async ({ visit, assert }) => {
    const organization = await OrganizationFactory.apply('supplier').create()
    const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
    await ProductFactory.merge({ supplierId: supplier.id })
      .with('category')
      .createMany(PRODUCT_COUNT)

    const page = await visit('/fr/products')
    await page.setViewportSize({ width: 1600, height: 900 })

    await gridCards(page)
      .nth(CATALOGUE_PER_PAGE - 1)
      .waitFor({ state: 'visible' })
    assert.equal(await gridCards(page).count(), CATALOGUE_PER_PAGE)
    assert.equal(await gridColumns(page), 4)

    await page.getByRole('button', { name: 'Suivant' }).click()
    await page.waitForURL((url) => url.searchParams.get('page') === '2')
    await page.reload()
    await waitForHydration(page)
    await gridCards(page).first().waitFor({ state: 'visible' })
    assert.equal(await gridCards(page).count(), PRODUCT_COUNT - CATALOGUE_PER_PAGE)
  })
})
