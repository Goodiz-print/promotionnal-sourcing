import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { ProductFactory } from '#database/factories/product_factory'
import ProductTransformer from '#transformers/product_transformer'
import ProductEditTransformer from '#transformers/product_edit_transformer'
import AdminProductDetailTransformer from '#transformers/admin_product_detail_transformer'
import type Product from '#models/product'

/**
 * Validité des prix nets exposée par les transformers : `priceValidUntil` en
 * `AAAA-MM-JJ` (ou `null`) aux agences, au fournisseur et à l'équipe
 * plateforme. La validité de la grille de marquage reste interne.
 */
async function product(priceValidUntil: string | null): Promise<Product> {
  const row = await ProductFactory.merge({
    id: 21,
    supplierId: 3,
    categoryId: 4,
    slug: 'gourde-inox',
    reference: 'MID-000021',
    supplierReference: 'FX2002',
    priceValidUntil: priceValidUntil === null ? null : DateTime.fromISO(priceValidUntil),
    markingPriceValidUntil: DateTime.fromISO('2027-06-30'),
    createdAt: DateTime.fromISO('2026-12-01T10:00:00.000Z', { zone: 'utc' }),
  }).make()
  ;(
    [
      'translations',
      'images',
      'variants',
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
  return row
}

const editOutput = (row: Product) => new ProductEditTransformer(row, () => '', 'fr').toObject()

const adminOutput = (row: Product) =>
  new AdminProductDetailTransformer(
    {
      product: row,
      visibilityStatus: 'published',
      moderationStatus: 'approved',
      moderationHistory: [],
      variants: [],
      priceTiers: [],
      images: [],
      translations: [],
      certifications: [],
      attributes: [],
      supplierName: 'Midocean',
      supplierSlug: 'midocean',
      supplierOrganizationId: 9,
      categoryName: null,
      categorySlug: null,
      variantsCount: 0,
      imagesCount: 0,
    },
    { canManage: false, locale: 'fr' }
  ).toObject()

/** La validité de la grille de marquage ne sort jamais vers le front. */
function assertNoMarkingValidity(
  output: object,
  assert: {
    notProperty(object: object, property: string): void
    notInclude(a: string, b: string): void
  }
) {
  assert.notProperty(output, 'markingPriceValidUntil')
  assert.notInclude(JSON.stringify(output), '2027-06-30')
}

test.group('Transformers produit — validité des prix', () => {
  test('ProductTransformer (agences) : date AAAA-MM-JJ, null sans échéance', async ({ assert }) => {
    const output = new ProductTransformer(await product('2027-01-31'), 'fr').toObject()
    assert.equal(output.priceValidUntil, '2027-01-31')
    assertNoMarkingValidity(output, assert)
    assert.isNull(new ProductTransformer(await product(null), 'fr').toObject().priceValidUntil)
  })

  test('ProductEditTransformer (fournisseur) : date AAAA-MM-JJ, null sans échéance', async ({
    assert,
  }) => {
    const output = editOutput(await product('2026-06-30'))
    assert.equal(output.priceValidUntil, '2026-06-30')
    assertNoMarkingValidity(output, assert)
    assert.isNull(editOutput(await product(null)).priceValidUntil)
  })

  test('AdminProductDetailTransformer (plateforme) : date AAAA-MM-JJ, null sans échéance', async ({
    assert,
  }) => {
    const output = adminOutput(await product('2027-01-31'))
    assert.equal(output.priceValidUntil, '2027-01-31')
    assertNoMarkingValidity(output, assert)
    assert.isNull(adminOutput(await product(null)).priceValidUntil)
  })
})
