import { test } from '@japa/runner'
import Attribute from '#models/attribute'
import AttributeValue from '#models/attribute_value'
import Category from '#models/category'
import CategoryAttribute from '#models/category_attribute'
import Product from '#models/product'
import ProductVariant from '#models/product_variant'
import { useDatabase } from '#tests/utils/setup'
import { seededDevUser } from '#tests/utils/organizations'
import { nextSupplierReference } from '#tests/utils/products'
import type { AttributeWithValuesType } from '#shared/types/attribute'

/**
 * Axes de déclinaison du formulaire produit fournisseur : seuls les attributs
 * `is_variant_axis` applicables au produit sont proposés sur les lignes de
 * variante, et une valeur d'un autre attribut est ignorée à l'écriture.
 */

/** Une catégorie du référentiel semé qui porte la taille. */
async function sizedCategoryId(): Promise<number> {
  const size = await Attribute.findByOrFail('slug', 'size')
  const link = await CategoryAttribute.query().where('attributeId', size.id).firstOrFail()
  return link.categoryId
}

function slugsOf(axes: AttributeWithValuesType[]): string[] {
  return axes.map((axis) => axis.slug)
}

/** Valeur d'un attribut semé qui n'est pas un axe (matière…). */
async function nonAxisValue(): Promise<AttributeValue> {
  return AttributeValue.query()
    .whereHas('attribute', (attribute) => attribute.where('isVariantAxis', false))
    .firstOrFail()
}

test.group('Formulaire produit fournisseur — axes de déclinaison', (group) => {
  useDatabase(group, { seed: 'full' })

  test('création sans catégorie : couleur et nuance seulement, avec leurs valeurs', async ({
    client,
    assert,
  }) => {
    const user = await seededDevUser('eurogoods-org')

    const response = await client.get('/fr/supplier/products/new').withInertia().loginAs(user)

    response.assertStatus(200)
    const axes: AttributeWithValuesType[] = response.inertiaProps.variantAxes
    assert.deepEqual(slugsOf(axes), ['color', 'color-shade'])
    assert.isTrue(axes.every((axis) => axis.isVariantAxis && axis.values.length > 0))
    assert.notProperty(response.inertiaProps, 'attributes')
  })

  test('rechargement partiel sur une catégorie à tailles : la taille s’ajoute', async ({
    client,
    assert,
  }) => {
    const user = await seededDevUser('eurogoods-org')
    const categoryId = await sizedCategoryId()

    const response = await client
      .get(`/fr/supplier/products/new?categoryId=${categoryId}`)
      .withInertiaPartialReload('supplier/products/create', ['facets', 'variantAxes'] as never[])
      .loginAs(user)

    const axes: AttributeWithValuesType[] = response.inertiaProps.variantAxes
    assert.includeMembers(slugsOf(axes), ['color', 'color-shade', 'size'])
    assert.isTrue(axes.every((axis) => axis.isVariantAxis))
    assert.isUndefined(response.inertiaProps.categories)
  })

  test('édition : axes de la catégorie du produit', async ({ client, assert }) => {
    const user = await seededDevUser('eurogoods-org')
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')

    const response = await client
      .get(`/fr/supplier/products/${product.id}/edit`)
      .withInertia()
      .loginAs(user)

    response.assertStatus(200)
    const axes: AttributeWithValuesType[] = response.inertiaProps.variantAxes
    assert.includeMembers(slugsOf(axes), ['color', 'color-shade'])
    assert.isTrue(axes.every((axis) => axis.isVariantAxis))
  })

  test('un membre acheteur ne voit pas le formulaire (403)', async ({ client }) => {
    const user = await seededDevUser('promotionnal-sourcing')

    const response = await client.get('/fr/supplier/products/new').withInertia().loginAs(user)

    response.assertStatus(403)
  })

  test('mise à jour : la valeur hors axe est ignorée, la couleur est écrite', async ({
    client,
    assert,
  }) => {
    const user = await seededDevUser('eurogoods-org')
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    const blue = await AttributeValue.findByOrFail('value', 'blue')
    const other = await nonAxisValue()

    const response = await client
      .post(`/fr/supplier/products/${product.id}`)
      .withInertia()
      .withCsrfToken()
      .loginAs(user)
      .json({ variants: [{ sku: 'AXES-1', attributeValueIds: [blue.id, other.id] }] })

    response.assertStatus(200)
    const variant = await ProductVariant.query()
      .where('productId', product.id)
      .where('sku', 'AXES-1')
      .preload('attributes')
      .firstOrFail()
    assert.deepEqual(
      variant.attributes.map((row) => row.attributeValueId),
      [blue.id]
    )
  })

  test('création : une valeur inconnue sur une déclinaison est refusée', async ({
    client,
    assert,
  }) => {
    const user = await seededDevUser('eurogoods-org')
    const crayon = await Category.findByOrFail('slug', 'crayon')

    const response = await client
      .post('/fr/supplier/products')
      .redirects(0)
      .withCsrfToken()
      .loginAs(user)
      .json({
        categoryId: crayon.id,
        supplierReference: nextSupplierReference(),
        sourceLocale: 'fr',
        translations: { fr: { name: 'Mug Axes Inconnus', description: null } },
        currency: 'EUR',
        variants: [{ sku: 'AXES-X', attributeValueIds: [999_999_999] }],
      })

    // Redirection vers le formulaire, erreur rattachée au champ de la ligne.
    response.assertStatus(302)
    assert.include(
      Object.keys(response.flashMessages().inputErrorsBag ?? {}),
      'variants.0.attributeValueIds'
    )
    assert.isNull(await Product.findBy('slug', 'mug-axes-inconnus'))
    assert.lengthOf(await ProductVariant.query().where('sku', 'AXES-X'), 0)
  })
})
