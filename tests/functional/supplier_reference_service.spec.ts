import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import AttributeValueTranslation from '#models/attribute_value_translation'
import Category from '#models/category'
import SupplierReferenceService, {
  FALLBACK_CATEGORY_SLUG,
} from '#services/supplier_feed/supplier_reference_service'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { AttributeValueFactory } from '#database/factories/attribute_value_factory'
import { CertificationFactory } from '#database/factories/certification_factory'
import { CertificationTranslationFactory } from '#database/factories/certification_translation_factory'
import { useDatabase } from '#tests/utils/setup'
import { SIZE_ATTRIBUTE_SLUG } from '#shared/types/supplier_feed'

/** Attribut `size` avec « M » (slug), « 2XL » (synonyme « XXL ») et « Tailles enfant » (traduction). */
async function seedSizes() {
  const size = await AttributeFactory.merge({ slug: SIZE_ATTRIBUTE_SLUG }).create()
  const values = await AttributeValueFactory.merge([
    { attributeId: size.id, slug: 'm' },
    { attributeId: size.id, slug: '2xl', synonyms: ['XXL'] },
    { attributeId: size.id, slug: 'kids' },
  ]).createMany(3)
  const [medium, double, kids] = values
  await AttributeValueTranslation.create({
    attributeValueId: kids.id,
    locale: 'fr',
    label: 'Tailles enfant',
    isAuto: false,
  })
  return { medium, double, kids }
}

/** Référentiels chargés par le service résolu dans le conteneur. */
async function loadReferences(options?: { createFallback?: boolean }) {
  const service = await app.container.make(SupplierReferenceService)
  return service.load(options)
}

test.group('SupplierReferenceService — load', (group) => {
  useDatabase(group, { seed: 'none' })

  test('tailles : rapprochées par slug, synonyme et traduction', async ({ assert }) => {
    const { medium, double, kids } = await seedSizes()
    const refs = await loadReferences()

    assert.deepEqual(refs.sizes.match('m'), [medium.id])
    assert.deepEqual(refs.sizes.match('XXL'), [double.id])
    assert.deepEqual(refs.sizes.match('2XL'), [double.id])
    assert.deepEqual(refs.sizes.match('Tailles enfant'), [kids.id])
    // La valeur `kids` reçoit les âges d'enfant.
    assert.deepEqual(refs.sizes.match('5-6'), [kids.id])
    assert.equal(refs.values.get(double.id)?.slug, '2xl')
  })

  test('tailles : une valeur d’un autre attribut n’est pas une taille', async ({ assert }) => {
    await seedSizes()
    const other = await AttributeFactory.create()
    await AttributeValueFactory.merge({ attributeId: other.id, slug: 'xs' }).create()
    const refs = await loadReferences()

    assert.deepEqual(refs.sizes.match('XS'), [])
  })

  test('sans attribut `size` : aucune taille rapprochée', async ({ assert }) => {
    const refs = await loadReferences()

    assert.deepEqual(refs.sizes.match('M'), [])
    assert.deepEqual(refs.sizes.unmatchedParts('M'), ['M'])
  })

  test('dry-run : la catégorie de repli n’est pas créée', async ({ assert }) => {
    const refs = await loadReferences({ createFallback: false })

    assert.equal(refs.fallbackCategoryId, 0)
    assert.isNull(await Category.findBy('slug', FALLBACK_CATEGORY_SLUG))
  })
})

test.group('SupplierReferenceService — labels de conformité', (group) => {
  useDatabase(group)

  test('load : un label se rapproche par son slug, ses synonymes et ses noms traduits', async ({
    assert,
  }) => {
    const label = await CertificationFactory.merge({
      slug: 'forest-label',
      synonyms: ['FLX'],
    }).create()
    await CertificationTranslationFactory.merge({
      certificationId: label.id,
      locale: 'en',
      name: 'Woodland Seal',
    }).create()

    const { certifications } = await loadReferences({ createFallback: false })

    assert.equal(certifications.match('Forest label'), label.id)
    assert.equal(certifications.match('flx'), label.id)
    assert.equal(certifications.match('Woodland Seal'), label.id)
    assert.isNull(certifications.match('PETA'))
  })
})
