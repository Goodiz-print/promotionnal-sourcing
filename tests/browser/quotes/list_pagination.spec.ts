import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { CategoryFactory } from '#database/factories/category_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { RfqFactory } from '#database/factories/rfq_factory'
import Organization from '#models/organization'
import Supplier from '#models/supplier'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { seededDevUser } from '#tests/utils/organizations'
import { LIST_PER_PAGE, SUPPLIER_PRODUCTS_PER_PAGE } from '#shared/helpers/pagination'

/**
 * Listes paginées (#339) : « Mes demandes » de l'agence et produits d'une fiche
 * fournisseur. Seed `full` requis.
 */
test.group('Listes paginées (#339)', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test('« Mes demandes » : la page 2 se charge et survit au rechargement', async ({
    visit,
    browserContext,
  }) => {
    const user = await seededDevUser('promotionnal-sourcing')
    const org = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const count = LIST_PER_PAGE + 5
    // Dans le futur : ces demandes sont les plus récentes, donc en tête de liste.
    const base = DateTime.now().plus({ days: 1 })
    await Promise.all(
      Array.from({ length: count }, (_, index) =>
        RfqFactory.merge({
          buyerOrganizationId: org.id,
          createdByUserId: user.id,
          title: `Pagination RFQ ${String(index).padStart(2, '0')}`,
          status: 'published',
          publishedAt: base.plus({ hours: index }),
          createdAt: base.plus({ hours: index }),
        }).create()
      )
    )

    await browserContext.loginAs(user)
    const page = await visit('/fr/rfqs')
    await page.getByText(`Pagination RFQ ${count - 1}`).waitFor()
    await page.getByText('1 / ', { exact: false }).waitFor()
    await page.getByText('Pagination RFQ 00').waitFor({ state: 'detached' })

    await page.getByRole('button', { name: 'Suivant' }).click()
    await page.waitForURL('**/fr/rfqs?page=2')
    await page.getByText('Pagination RFQ 00').waitFor()
    await page.getByText(`Pagination RFQ ${count - 1}`).waitFor({ state: 'detached' })

    await page.reload()
    await waitForHydration(page)
    await page.getByText('Pagination RFQ 00').waitFor()
  })

  test('fiche fournisseur : les produits se parcourent par pages', async ({ visit }) => {
    const supplier = await Supplier.findByOrFail('slug', 'eurogoods')
    const category = await CategoryFactory.create()
    await ProductFactory.merge({ supplierId: supplier.id, categoryId: category.id }).createMany(
      SUPPLIER_PRODUCTS_PER_PAGE
    )

    const page = await visit('/fr/suppliers/eurogoods')
    await page.getByText('1 / 2').waitFor()

    await page.getByRole('button', { name: 'Suivant' }).click()
    await page.waitForURL('**/fr/suppliers/eurogoods?page=2')
    await page.getByText('2 / 2').waitFor()

    await page.reload()
    await waitForHydration(page)
    await page.getByText('2 / 2').waitFor()
  })
})
