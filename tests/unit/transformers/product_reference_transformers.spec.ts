import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { ProductFactory } from '#database/factories/product_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import ProductTransformer from '#transformers/product_transformer'
import ProductEditTransformer from '#transformers/product_edit_transformer'
import AdminProductTransformer from '#transformers/admin_product_transformer'
import AdminProductDetailTransformer from '#transformers/admin_product_detail_transformer'
import type Product from '#models/product'

/**
 * Références d'un produit exposées par les transformers : la référence interne
 * (`reference`) et la référence fournisseur (`supplierReference`), jamais
 * l'identifiant de flux (`externalId`), clé technique d'import.
 */
async function product(): Promise<Product> {
  const row = await ProductFactory.merge({
    id: 12,
    supplierId: 3,
    categoryId: 4,
    slug: 'mug-bleu',
    supplierReference: '10234500',
    reference: 'PFC-10234500',
    externalId: 'FEED-SECRET-ID',
    createdAt: DateTime.fromISO('2026-12-01T10:00:00.000Z', { zone: 'utc' }),
  }).make()
  row.$setRelated('translations', [])
  return row
}

function assertNoFeedId(
  output: unknown,
  assert: { notInclude(haystack: string, needle: string): void }
) {
  assert.notInclude(JSON.stringify(output), 'FEED-SECRET-ID')
}

test.group('Transformers produit — références', () => {
  test('ProductTransformer expose les deux références', async ({ assert }) => {
    const output = new ProductTransformer(await product(), 'fr').toObject()

    assert.equal(output.reference, 'PFC-10234500')
    assert.equal(output.supplierReference, '10234500')
    assert.notProperty(output, 'externalId')
    assertNoFeedId(output, assert)
  })

  test('ProductEditTransformer expose les deux références et le préfixe', async ({ assert }) => {
    const row = await product()
    ;(
      [
        'certifications',
        'attributeValues',
        'images',
        'variants',
        'priceTiers',
        'documents',
        'markingPositions',
        'markingPriceTiers',
      ] as const
    ).forEach((relation) => row.$setRelated(relation, []))
    row.$setRelated('packaging', null)
    row.$setRelated(
      'supplier',
      await SupplierFactory.merge({ id: 3, referencePrefix: 'PFC' }).make()
    )

    const output = new ProductEditTransformer(row, () => '', 'fr').toObject()

    assert.equal(output.reference, 'PFC-10234500')
    assert.equal(output.supplierReference, '10234500')
    assert.equal(output.referencePrefix, 'PFC')
    assertNoFeedId(output, assert)
  })

  test('AdminProductTransformer expose les deux références', async ({ assert }) => {
    const row = await product()
    row.$extras = { variants_count: 0, images_count: 0 }

    const output = new AdminProductTransformer(row, {
      names: new Map(),
      visibilityStatuses: new Map(),
      locale: 'fr',
    }).toObject()

    assert.equal(output.reference, 'PFC-10234500')
    assert.equal(output.supplierReference, '10234500')
    assertNoFeedId(output, assert)
  })

  test('AdminProductDetailTransformer expose les deux références', async ({ assert }) => {
    const output = new AdminProductDetailTransformer(
      {
        product: await product(),
        visibilityStatus: 'published',
        moderationStatus: 'approved',
        moderationHistory: [],
        variants: [],
        priceTiers: [],
        images: [],
        translations: [],
        certifications: [],
        attributes: [],
        supplierName: 'PF Concept',
        supplierSlug: 'pf-concept',
        supplierOrganizationId: 9,
        categoryName: null,
        categorySlug: null,
        variantsCount: 0,
        imagesCount: 0,
      },
      { canManage: false, locale: 'fr' }
    ).toObject()

    assert.equal(output.reference, 'PFC-10234500')
    assert.equal(output.supplierReference, '10234500')
    assertNoFeedId(output, assert)
  })
})
