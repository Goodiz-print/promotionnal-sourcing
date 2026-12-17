import { test } from '@japa/runner'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import AttributeTranslation from '#models/attribute_translation'
import type Product from '#models/product'
import ProductAttribute from '#models/product_attribute'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { assertToast, button } from '#tests/browser/utils/pages'
import { createSupplierOrgWithProduct } from '#tests/browser/utils/supplier'
import type Attribute from '#models/attribute'

/**
 * Complétude des fiches (non bloquante) : caractéristique obligatoire de la
 * catégorie manquante et origine non renseignée. Encart du tableau de bord →
 * liste filtrée avec badge → bandeau du formulaire nommant la caractéristique ;
 * une fois saisies, les deux alertes disparaissent (rechargement complet).
 */

/**
 * Place le produit dans une catégorie enfant dont le parent exige
 * « Contenance » (nombre, traduit en français). Rien n'est renseigné.
 */
async function requireCapacity(product: Product): Promise<Attribute> {
  const parent = await CategoryFactory.create()
  const child = await CategoryFactory.merge({ parentId: parent.id }).create()
  const capacity = await AttributeFactory.apply('number').merge({ unit: 'ml' }).create()
  await AttributeTranslation.create({ attributeId: capacity.id, locale: 'fr', name: 'Contenance' })
  await CategoryAttributeFactory.merge({
    categoryId: parent.id,
    attributeId: capacity.id,
    isRequiredForPublication: true,
    position: 1,
  }).create()
  await product.merge({ categoryId: child.id, originCountry: null, originZone: null }).save()
  return capacity
}

test.group('Complétude produit — caractéristiques obligatoires et origine', (group) => {
  useBrowserApp(group, { seed: 'roles' })

  test('du tableau de bord à la fiche, puis disparition une fois saisies', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const { owner, product } = await createSupplierOrgWithProduct('Gourde Inox')
    const capacity = await requireCapacity(product)
    await browserContext.loginAs(owner)

    const page = await visit('/fr/dashboard')
    await page.getByTestId('product-quality-alert').waitFor()
    await page.assertTextContains(
      '[data-testid="product-quality-alert-missing_required_attribute"]',
      '1 produit publié sans une caractéristique obligatoire'
    )
    await page.assertTextContains(
      '[data-testid="product-quality-alert-missing_origin"]',
      '1 produit publié sans origine'
    )

    // Lien de l'encart → liste filtrée, badge sur la ligne.
    await page
      .getByTestId('product-quality-alert-missing_required_attribute')
      .getByRole('link', { name: 'Voir' })
      .click()
    await page.waitForURL('**/fr/supplier/products?quality=missing_required_attribute')
    await page.getByTestId('quality-badge-missing_required_attribute').waitFor()
    await page.getByTestId('quality-badge-missing_origin').waitFor()
    assert.equal(
      await page.locator('#product-quality-filter').inputValue(),
      'missing_required_attribute'
    )

    // Fiche : le bandeau nomme la caractéristique et demande l'origine.
    await page.getByRole('link', { name: 'Gourde Inox' }).click()
    await page.waitForURL(`**/fr/supplier/products/${product.id}/edit`)
    await page.assertTextContains(
      '[data-testid="quality-edit-missing_required_attribute"]',
      'Renseignez les caractéristiques obligatoires de la catégorie : Contenance.'
    )
    await page.assertTextContains(
      '[data-testid="quality-edit-missing_origin"]',
      "Indiquez le pays d'origine du produit."
    )

    // Saisie : rien n'empêche d'enregistrer, et les deux manques sont comblés.
    await page.getByLabel('Contenance').fill('500')
    await page.getByLabel("Pays d'origine", { exact: true }).click()
    await page.getByRole('combobox', { name: 'Rechercher un pays…' }).fill('France')
    await page.getByRole('option', { name: 'France', exact: true }).click()
    await button(page, 'Enregistrer').click()
    await page.assertPath('/fr/supplier/products')
    await assertToast(page, 'Produit mis à jour.')

    await product.refresh()
    assert.equal(product.originCountry, 'FR')
    const row = await ProductAttribute.query()
      .where('productId', product.id)
      .where('attributeId', capacity.id)
      .firstOrFail()
    assert.equal(row.valueNumber, '500.00')

    // Rechargement complet : plus ces deux alertes sur la fiche ni au filtre.
    const edit = await visit(`/fr/supplier/products/${product.id}/edit`)
    await waitForHydration(edit)
    assert.equal(await edit.getByTestId('quality-edit-missing_required_attribute').count(), 0)
    assert.equal(await edit.getByTestId('quality-edit-missing_origin').count(), 0)

    await edit.goto('/fr/supplier/products?quality=missing_required_attribute')
    await waitForHydration(edit)
    await edit.getByTestId('quality-filter-empty').waitFor()
  })
})
