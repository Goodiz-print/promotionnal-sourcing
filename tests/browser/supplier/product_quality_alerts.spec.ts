import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { ProductImageFactory } from '#database/factories/product_image_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import { UserFactory } from '#database/factories/user_factory'
import ProductTranslation from '#models/product_translation'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { createSupplierOrgWithProduct } from '#tests/browser/utils/supplier'
import { joinOrganization } from '#tests/utils/organizations'
import type Product from '#models/product'

/**
 * Alertes « produits incomplets » (images, texte fr/en) :
 * - fournisseur : encart du tableau de bord → liste filtrée avec badges →
 *   bandeau du formulaire ; l'alerte disparaît une fois la fiche complétée ;
 * - back-office : compteurs et encart de l'accueil → liste admin filtrée.
 */

/** Complète la fiche : une image, nom et description en fr et en, origine. */
async function completeProduct(product: Product): Promise<void> {
  await product.merge({ originCountry: 'FR' }).save()
  await ProductImageFactory.merge({ productId: product.id }).create()
  await ProductTranslation.query()
    .where('productId', product.id)
    .where('locale', 'fr')
    .update({ description: 'Mug en céramique bleue' })
  await ProductTranslationFactory.merge({
    productId: product.id,
    locale: 'en',
    name: 'Blue mug',
    description: 'Blue ceramic mug',
  }).create()
}

/** Rechargement complet : relit l'état en base. */
async function reload(page: Page): Promise<void> {
  await page.reload()
  await waitForHydration(page)
}

test.group('Alertes qualité produit — fournisseur', (group) => {
  useBrowserApp(group, { seed: 'roles' })

  test('du tableau de bord à la fiche, puis disparition une fois complétée', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const { owner, product } = await createSupplierOrgWithProduct('Mug Bleu')
    await browserContext.loginAs(owner)

    const page = await visit('/fr/dashboard')
    const alert = page.getByTestId('product-quality-alert')
    await alert.waitFor()
    await page.assertTextContains(
      '[data-testid="product-quality-alert-missing_image"]',
      '1 produit publié sans image'
    )

    // Lien de l'encart → liste filtrée sur les produits publiés sans image.
    await page
      .getByTestId('product-quality-alert-missing_image')
      .getByRole('link', { name: 'Voir' })
      .click()
    await page.waitForURL('**/fr/supplier/products?quality=missing_image')
    await page.assertTextContains('body', 'Mug Bleu')
    await page.getByTestId('quality-badge-missing_image').waitFor()
    assert.equal(await page.locator('#product-quality-filter').inputValue(), 'missing_image')

    // Fiche : le bandeau dit ce qui manque.
    await page.getByRole('link', { name: 'Mug Bleu' }).click()
    await page.waitForURL(`**/fr/supplier/products/${product.id}/edit`)
    await page.assertTextContains(
      '[data-testid="product-quality-banner"]',
      'Cette fiche est incomplète'
    )
    await page.assertTextContains(
      '[data-testid="product-quality-banner"]',
      'Renseignez le nom et la description en FR, EN.'
    )

    // Fiche complétée : plus d'alerte, ni au tableau de bord ni dans la liste.
    await completeProduct(product)
    await reload(page)
    assert.equal(await page.getByTestId('product-quality-banner').count(), 0)

    await page.goto('/fr/supplier/products?quality=missing_image')
    await waitForHydration(page)
    await page.getByTestId('quality-filter-empty').waitFor()

    await page.goto('/fr/dashboard')
    await waitForHydration(page)
    await page.getByTestId('supplier-summary').waitFor()
    assert.equal(await page.getByTestId('product-quality-alert').count(), 0)
  })

  test('le filtre de la liste recharge les produits concernés', async ({
    visit,
    browserContext,
  }) => {
    const { owner } = await createSupplierOrgWithProduct('Gourde Verte')
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/products')
    await page.locator('#product-quality-filter').selectOption('missing_translation')

    await page.waitForURL('**/fr/supplier/products?quality=missing_translation')
    await page.assertTextContains('body', 'Gourde Verte')
    await page.getByTestId('quality-badge-missing_translation').waitFor()
  })

  test("le lien d'une alerte d'une autre organisation propose d'y basculer", async ({
    visit,
    browserContext,
    assert,
  }) => {
    const { owner } = await createSupplierOrgWithProduct('Stylo Rouge')
    const other = await createSupplierOrgWithProduct('Tote Bag Lin')
    await joinOrganization(owner, other.organization, 'owner', { asCurrent: false })
    await browserContext.loginAs(owner)

    const page = await visit(
      `/fr/supplier/products?quality=missing_image&organization=${other.organization.id}`
    )
    const notice = page.getByTestId('organization-switch-notice')
    await notice.waitFor()
    assert.equal(await page.getByText('Tote Bag Lin').count(), 0)

    await notice.getByRole('button', { name: `Passer sur ${other.organization.name}` }).click()
    await page.getByText('Tote Bag Lin').waitFor()
    assert.equal(await notice.count(), 0)

    // Rechargement complet : la bascule est persistée.
    await reload(page)
    await page.getByText('Tote Bag Lin').waitFor()
    await owner.refresh()
    assert.equal(owner.currentOrganizationId, other.organization.id)
  })
})

test.group('Alertes qualité produit — back-office', (group) => {
  useBrowserApp(group, { seed: 'roles' })

  test('compteurs et encart de l’accueil mènent à la liste filtrée', async ({
    visit,
    browserContext,
    assert,
  }) => {
    await createSupplierOrgWithProduct('Carnet Kraft')
    const admin = await UserFactory.apply('platformAdmin').create()
    await browserContext.loginAs(admin)

    const page = await visit('/fr/admin')
    await page.assertTextContains('[data-testid="counter-productsMissingImage"]', '1')
    await page.assertTextContains('[data-testid="counter-productsMissingTranslation"]', '1')
    await page.getByTestId('product-quality-alert').waitFor()

    await page.getByTestId('counter-productsMissingImage').click()
    await page.waitForURL('**/fr/admin/products?visibility=published&quality=missing_image')
    await page.assertTextContains('body', 'Carnet Kraft')

    // Rechargement complet : le filtre est relu depuis l'URL.
    await reload(page)
    assert.equal(await page.locator('#product-quality').inputValue(), 'missing_image')
  })
})
