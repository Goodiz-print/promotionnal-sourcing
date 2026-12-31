import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { ProductFactory } from '#database/factories/product_factory'
import { ProductImageFactory } from '#database/factories/product_image_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import { ProductVariantFactory } from '#database/factories/product_variant_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import ProductEditTransformer from '#transformers/product_edit_transformer'
import SupplierProductListTransformer from '#transformers/supplier_product_list_transformer'
import type Product from '#models/product'

/** Produit en mémoire, relations utiles aux alertes qualité vides. */
async function product(): Promise<Product> {
  const row = await ProductFactory.merge({
    id: 12,
    supplierId: 3,
    categoryId: 4,
    slug: 'mug-bleu',
    externalId: 'FEED-SECRET-ID',
    createdAt: DateTime.fromISO('2026-12-01T10:00:00.000Z', { zone: 'utc' }),
  }).make()
  ;(['translations', 'images', 'variants'] as const).forEach((relation) =>
    row.$setRelated(relation, [])
  )
  return row
}

async function frenchOnly(row: Product) {
  row.$setRelated('translations', [
    await ProductTranslationFactory.merge({
      productId: row.id,
      locale: 'fr',
      name: 'Mug',
      description: 'Mug bleu',
    }).make(),
  ])
}

test.group('SupplierProductListTransformer — manques', () => {
  test('produit sans image, traduction ni origine : trois manques', async ({ assert }) => {
    const output = new SupplierProductListTransformer(await product(), 'fr').toObject()

    assert.deepEqual(output.qualityIssues, [
      'missing_image',
      'missing_translation',
      'missing_origin',
    ])
    assert.equal(output.slug, 'mug-bleu')
    assert.notInclude(JSON.stringify(output), 'FEED-SECRET-ID')
  })

  test('variante active sans image et anglais manquant', async ({ assert }) => {
    const row = await product()
    row.$setRelated('images', [await ProductImageFactory.merge({ id: 5, productId: 12 }).make()])
    row.$setRelated('variants', [
      await ProductVariantFactory.merge({ productId: 12, imageId: null }).make(),
    ])
    await frenchOnly(row)

    row.originCountry = 'FR'

    const output = new SupplierProductListTransformer(row, 'fr').toObject()

    assert.deepEqual(output.qualityIssues, ['missing_variant_image', 'missing_translation'])
    assert.equal(output.name, 'Mug')
  })

  test('caractéristiques obligatoires lues de la colonne calculée, sans fuite', async ({
    assert,
  }) => {
    const row = await product()
    row.originZone = 'europe'
    row.$extras.missing_attribute_slugs = ['cap-type']

    const output = new SupplierProductListTransformer(row, 'fr').toObject()

    assert.deepEqual(output.qualityIssues, [
      'missing_image',
      'missing_translation',
      'missing_required_attribute',
    ])
    assert.notProperty(output, 'missingAttributes')
    assert.notInclude(JSON.stringify(output), 'cap-type')
  })
})

/** Produit prêt pour le formulaire d'édition : relations vides, texte en français seul. */
async function editable(): Promise<Product> {
  const row = await product()
  ;(
    [
      'certifications',
      'attributeValues',
      'productAttributes',
      'priceTiers',
      'documents',
      'markingPositions',
      'markingPriceTiers',
    ] as const
  ).forEach((relation) => row.$setRelated(relation, []))
  row.$setRelated('packaging', null)
  row.$setRelated('supplier', await SupplierFactory.merge({ id: 3 }).make())
  await frenchOnly(row)
  return row
}

test.group('ProductEditTransformer — manques', () => {
  test('expose les manques et les langues requises absentes', async ({ assert }) => {
    const row = await editable()

    const output = new ProductEditTransformer(row, () => '', 'fr').toObject()

    assert.deepEqual(output.quality, {
      issues: ['missing_image', 'missing_translation', 'missing_origin'],
      missingLocales: ['en'],
      missingAttributes: [],
    })
  })

  test('expose les caractéristiques obligatoires manquantes reçues', async ({ assert }) => {
    const row = await editable()
    row.originCountry = 'IT'

    const output = new ProductEditTransformer(row, () => '', 'fr', ['Contenance']).toObject()

    assert.deepEqual(output.quality, {
      issues: ['missing_image', 'missing_translation', 'missing_required_attribute'],
      missingLocales: ['en'],
      missingAttributes: ['Contenance'],
    })
  })
})
