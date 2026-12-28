import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button } from '#tests/browser/utils/pages'
import { createSupplierOrg } from '#tests/browser/utils/supplier'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import AttributeTranslation from '#models/attribute_translation'
import Product from '#models/product'
import ProductAttribute from '#models/product_attribute'
import Supplier from '#models/supplier'
import type Attribute from '#models/attribute'
import type Category from '#models/category'

/**
 * Caractéristiques saisies sur la fiche fournisseur (ADR 0009) : le formulaire
 * affiche les attributs de la catégorie choisie, avec leur type, et la valeur
 * saisie se retrouve après un rechargement complet.
 */
async function categoryWithFacets(): Promise<{
  category: Category
  grammage: Attribute
  recyclable: Attribute
}> {
  const category = await CategoryFactory.create()
  const grammage = await AttributeFactory.apply('number').merge({ unit: 'g/m²' }).create()
  const recyclable = await AttributeFactory.apply('boolean').create()
  await AttributeTranslation.create({ attributeId: grammage.id, locale: 'fr', name: 'Grammage' })
  await AttributeTranslation.create({
    attributeId: recyclable.id,
    locale: 'fr',
    name: 'Recyclable',
  })
  await CategoryAttributeFactory.merge({
    categoryId: category.id,
    attributeId: grammage.id,
    isFilter: true,
    position: 1,
  }).create()
  await CategoryAttributeFactory.merge({
    categoryId: category.id,
    attributeId: recyclable.id,
    isFilter: false,
    position: 2,
  }).create()
  return { category, grammage, recyclable }
}

test.group('Espace fournisseur — caractéristiques du produit', (group) => {
  useBrowserApp(group)

  test('les caractéristiques de la catégorie se saisissent et persistent', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const { owner, organization } = await createSupplierOrg()
    const { category, grammage, recyclable } = await categoryWithFacets()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/products/new')
    await page.getByLabel('Référence fournisseur').fill('SAC-01')
    await page.getByLabel('Nom').first().fill('Sac coton')
    await page.locator('#category').selectOption({ value: String(category.id) })

    // Les champs de la catégorie apparaissent après le rechargement partiel.
    await page.getByLabel('Grammage').fill('180')
    await page.getByLabel('Recyclable').selectOption('yes')
    await button(page, 'Enregistrer').click()

    await page.assertPath('/fr/supplier/products')
    await assertToast(page, 'Produit créé.')

    const supplier = await Supplier.findByOrFail('organizationId', organization.id)
    const product = await Product.findByOrFail('supplierId', supplier.id)
    const rows = await ProductAttribute.query().where('productId', product.id)
    const weight = rows.find((row) => row.attributeId === grammage.id)
    assert.equal(weight?.valueNumber, '180.00')
    assert.isTrue(rows.find((row) => row.attributeId === recyclable.id)?.valueBoolean)

    // Rechargement complet de l'édition : la saisie est relue en base.
    const edit = await visit(`/fr/supplier/products/${product.id}/edit`)
    await edit.assertPath(`/fr/supplier/products/${product.id}/edit`)
    await waitForHydration(edit)
    assert.equal(await edit.getByLabel('Grammage').inputValue(), '180')
    assert.equal(await edit.getByLabel('Recyclable').inputValue(), 'yes')
  })
})
