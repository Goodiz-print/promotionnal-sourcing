import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button } from '#tests/browser/utils/pages'
import { createSupplierOrg } from '#tests/browser/utils/supplier'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { AttributeValueFactory } from '#database/factories/attribute_value_factory'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import AttributeTranslation from '#models/attribute_translation'
import Product from '#models/product'
import ProductVariant from '#models/product_variant'
import Supplier from '#models/supplier'

/**
 * Lignes de déclinaison du formulaire produit fournisseur : seuls les axes de
 * déclinaison applicables au produit (couleur commune, taille de la catégorie)
 * sont proposés, et la valeur choisie se retrouve après un rechargement.
 */
async function categoryWithAxes() {
  const category = await CategoryFactory.create()
  const color = await AttributeFactory.merge({ slug: 'color', isVariantAxis: true }).create()
  const size = await AttributeFactory.merge({ slug: 'size', isVariantAxis: true }).create()
  const material = await AttributeFactory.create()
  await AttributeTranslation.createMany([
    { attributeId: color.id, locale: 'fr', name: 'Couleur' },
    { attributeId: size.id, locale: 'fr', name: 'Taille' },
    { attributeId: material.id, locale: 'fr', name: 'Matière' },
  ])
  await AttributeValueFactory.merge({ attributeId: color.id, value: 'Bleu' }).create()
  const [, medium] = await AttributeValueFactory.merge({ attributeId: size.id }).createMany(2)
  await AttributeValueFactory.merge({ attributeId: material.id }).create()
  await CategoryAttributeFactory.merge({ categoryId: category.id, attributeId: size.id }).create()
  await CategoryAttributeFactory.merge({
    categoryId: category.id,
    attributeId: material.id,
  }).create()
  return { category, color, size, material, medium }
}

test.group('Espace fournisseur — axes de déclinaison', (group) => {
  useBrowserApp(group)

  test('la ligne de variante ne propose que les axes, la taille choisie persiste', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const { owner, organization } = await createSupplierOrg()
    const { category, medium } = await categoryWithAxes()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/products/new')
    await page.getByLabel('Référence fournisseur').fill('TEE-01')
    await page.getByLabel('Nom').first().fill('Tee-shirt coton')
    await page.locator('#category').selectOption({ value: String(category.id) })
    await button(page, 'Ajouter une variante').click()
    await page.getByLabel('SKU').fill('TEE-01-M')

    // Les axes de la catégorie arrivent avec le rechargement partiel.
    const axes = page.getByTestId('variant-axes')
    await axes.getByLabel('Taille').selectOption({ value: String(medium.id) })
    assert.isTrue(await axes.getByLabel('Couleur').isVisible())
    assert.equal(await axes.getByLabel('Matière').count(), 0)
    await button(page, 'Enregistrer').click()

    await page.assertPath('/fr/supplier/products')
    await assertToast(page, 'Produit créé.')

    const supplier = await Supplier.findByOrFail('organizationId', organization.id)
    const product = await Product.findByOrFail('supplierId', supplier.id)
    const variant = await ProductVariant.query()
      .where('productId', product.id)
      .preload('attributes')
      .firstOrFail()
    assert.equal(variant.sku, 'TEE-01-M')
    assert.deepEqual(
      variant.attributes.map((row) => row.attributeValueId),
      [medium.id]
    )

    // Rechargement complet de l'édition : la taille est relue en base.
    const edit = await visit(`/fr/supplier/products/${product.id}/edit`)
    await waitForHydration(edit)
    const editAxes = edit.getByTestId('variant-axes')
    assert.equal(await editAxes.getByLabel('Taille').inputValue(), String(medium.id))
    assert.equal(await editAxes.getByLabel('Matière').count(), 0)
  })

  test('changer pour une catégorie sans taille retire la taille choisie', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const { owner, organization } = await createSupplierOrg()
    const { category, medium } = await categoryWithAxes()
    const mugs = await CategoryFactory.create()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/products/new')
    await page.getByLabel('Référence fournisseur').fill('MUG-01')
    await page.getByLabel('Nom').first().fill('Mug')
    await page.locator('#category').selectOption({ value: String(category.id) })
    await button(page, 'Ajouter une variante').click()
    await page.getByLabel('SKU').fill('MUG-01-BLEU')
    const axes = page.getByTestId('variant-axes')
    await axes.getByLabel('Taille').selectOption({ value: String(medium.id) })

    // Nouvelle catégorie sans taille : le sélecteur disparaît avec sa valeur.
    await page.locator('#category').selectOption({ value: String(mugs.id) })
    await axes.getByLabel('Taille').waitFor({ state: 'detached' })
    await button(page, 'Enregistrer').click()

    await page.assertPath('/fr/supplier/products')
    await assertToast(page, 'Produit créé.')
    const supplier = await Supplier.findByOrFail('organizationId', organization.id)
    const product = await Product.findByOrFail('supplierId', supplier.id)
    const variant = await ProductVariant.query()
      .where('productId', product.id)
      .preload('attributes')
      .firstOrFail()
    assert.equal(variant.sku, 'MUG-01-BLEU')
    assert.deepEqual(variant.attributes, [])
  })
})
