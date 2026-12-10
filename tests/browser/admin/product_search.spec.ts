import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { UserFactory } from '#database/factories/user_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'

/**
 * Recherche de la liste des produits du back-office (#340) : les produits
 * viennent de l'index admin (moteur factice), et la liste retombe sur
 * PostgreSQL quand l'index ne répond pas. Le terme reste dans l'URL.
 */
async function makeProducts() {
  const supplier = await SupplierFactory.create()
  const category = await CategoryFactory.create()
  const scope = { supplierId: supplier.id, categoryId: category.id }
  const target = await ProductFactory.merge(scope).create()
  const other = await ProductFactory.merge(scope).create()
  return { target, other }
}

async function search(page: Page, term: string): Promise<void> {
  await page.getByRole('searchbox', { name: 'Rechercher', exact: true }).fill(term)
  await page.getByRole('button', { name: 'Filtrer' }).click()
  await page.waitForURL((url) => url.searchParams.get('search') === term)
}

const productLink = (page: Page, slug: string) => page.getByRole('link', { name: slug })

test.group('Admin — recherche produit (#340)', (group) => {
  useBrowserApp(group)

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine(true)
    return () => handle.restore()
  })

  test('la recherche liste les produits trouvés par l’index, même après rechargement', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const { target, other } = await makeProducts()
    handle.admin.hits = [target.id]
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())

    const page = await visit('/fr/admin/products')
    await search(page, target.reference)

    await productLink(page, target.slug).waitFor()
    assert.equal(await productLink(page, other.slug).count(), 0)

    await page.reload()
    await waitForHydration(page)
    await productLink(page, target.slug).waitFor()
    assert.equal(await productLink(page, other.slug).count(), 0)
    assert.equal(
      await page.getByRole('searchbox', { name: 'Rechercher', exact: true }).inputValue(),
      target.reference
    )
    assert.deepEqual(handle.admin.queries.at(-1)?.query, target.reference)
  })

  test('index injoignable : la recherche retombe sur PostgreSQL', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const { target, other } = await makeProducts()
    handle.admin.hits = new Error('unreachable')
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())

    const page = await visit('/fr/admin/products')
    await search(page, target.supplierReference)

    await productLink(page, target.slug).waitFor()
    assert.equal(await productLink(page, other.slug).count(), 0)
  })
})
