import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import type { Page } from 'playwright'
import Product from '#models/product'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { UserFactory } from '#database/factories/user_factory'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { createOrganizationWithOwner } from '#tests/utils/organizations'

/** Jour à Paris décalé de `days`, en date Lucid. */
const parisDay = (days: number) =>
  DateTime.now().setZone('Europe/Paris').plus({ days }).startOf('day')

/** Fiche publiée d'un fournisseur actif, aux prix valables jusqu'à `priceValidUntil`. */
async function publishedProduct(priceValidUntil: DateTime | null): Promise<Product> {
  const organization = await OrganizationFactory.apply('supplier').create()
  const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
  return ProductFactory.merge({ supplierId: supplier.id, priceValidUntil })
    .with('category')
    .create()
}

const validity = (page: Page) => page.getByTestId('price-validity')

/** Texte de la mention, sans espaces de bord. */
const validityText = (page: Page) =>
  validity(page)
    .innerText()
    .then((text) => text.trim())

/**
 * Validité des prix nets fournisseurs (`products.price_valid_until`) : mention
 * « Prix valables jusqu'au … » sur la fiche vue par une agence et dans la
 * tarification du back-office, « Prix expirés » une fois la date passée.
 */
test.group('Catalogue — validité des prix', (group) => {
  useBrowserApp(group)

  test('la fiche produit annonce « Prix valables jusqu’au », même après rechargement', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const validUntil = parisDay(30)
    const product = await publishedProduct(validUntil)
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)

    const page = await visit(`/fr/products/${product.slug}`)
    const expected = `Prix valables jusqu'au ${validUntil.toFormat('dd/MM/yyyy')}`
    await validity(page).waitFor()
    assert.equal(await validityText(page), expected)

    // Valeur lue en base au rendu serveur, identique après hydratation.
    await page.reload()
    await waitForHydration(page)
    assert.equal(await validityText(page), expected)
    const stored = await Product.findOrFail(product.id)
    assert.equal(stored.priceValidUntil?.toISODate(), validUntil.toISODate())
  })

  test('date passée : « Prix expirés » ; sans échéance : aucune mention', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const expired = await publishedProduct(parisDay(-1))
    const open = await publishedProduct(null)
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)

    const page = await visit(`/fr/products/${expired.slug}`)
    await validity(page).waitFor()
    assert.equal(await validityText(page), 'Prix expirés')

    await page.goto(`/fr/products/${open.slug}`)
    await waitForHydration(page)
    await page.locator('h1').waitFor()
    assert.equal(await validity(page).count(), 0)
  })

  test('le back-office affiche la validité dans la tarification', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const validUntil = parisDay(45)
    const product = await publishedProduct(validUntil)
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())

    const page = await visit(`/fr/admin/products/${product.id}`)
    await validity(page).waitFor()
    assert.equal(
      await validityText(page),
      `Prix valables jusqu'au ${validUntil.toFormat('dd/MM/yyyy')}`
    )
  })
})
