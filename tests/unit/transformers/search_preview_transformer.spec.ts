import { test } from '@japa/runner'
import { ProductFactory } from '#database/factories/product_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import SearchPreviewTransformer from '#transformers/search_preview_transformer'

async function product() {
  const model = await ProductFactory.merge({
    id: 12,
    supplierId: 3,
    categoryId: 5,
    slug: 'gourde-inox',
    reference: 'REF-SECRETE',
    imageUrl: 'https://cdn.test/gourde.jpg',
    priceMin: '2.40',
    currency: 'EUR',
    brand: 'Kleo',
  }).make()
  const translations = await ProductTranslationFactory.merge([
    { productId: 12, locale: 'fr', name: 'Gourde inox', description: 'Longue description' },
    { productId: 12, locale: 'en', name: 'Steel bottle' },
  ]).makeMany(2)
  model.$setRelated('translations', translations)
  return model
}

test.group('SearchPreviewTransformer', () => {
  test('expose le strict nécessaire à une ligne d’aperçu, dans la langue demandée', async ({
    assert,
  }) => {
    assert.deepEqual(new SearchPreviewTransformer(await product(), 'en').toObject(), {
      id: 12,
      slug: 'gourde-inox',
      imageUrl: 'https://cdn.test/gourde.jpg',
      priceMin: '2.40',
      currency: 'EUR',
      name: 'Steel bottle',
    })
  })

  test('n’expose ni fournisseur, ni référence, ni description', async ({ assert }) => {
    const output = new SearchPreviewTransformer(await product(), 'fr').toObject()

    assert.equal(output.name, 'Gourde inox')
    assert.sameMembers(Object.keys(output), [
      'id',
      'slug',
      'imageUrl',
      'priceMin',
      'currency',
      'name',
    ])
  })

  test('langue absente : repli sur la langue source ; sans traduction : nom nul', async ({
    assert,
  }) => {
    const model = await product()
    assert.equal(new SearchPreviewTransformer(model, 'de').toObject().name, 'Gourde inox')

    model.$setRelated('translations', [])
    assert.isNull(new SearchPreviewTransformer(model, 'fr').toObject().name)
  })
})
