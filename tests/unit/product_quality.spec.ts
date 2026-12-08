import { test } from '@japa/runner'
import {
  formatLocaleCodes,
  productQualityAlertQuery,
  missingImageSql,
  missingRequiredLocales,
  missingTranslationSql,
  productQualityCountsFromRow,
  productQualityFilterFor,
  productQualityFilterSql,
  productQualityReport,
  publishedProductSql,
} from '#shared/helpers/product_quality'
import type { ProductQualityInput } from '#shared/types/product_quality'

const COMPLETE: ProductQualityInput = {
  imageCount: 2,
  variants: [{ isActive: true, imageId: 10 }],
  translations: [
    { locale: 'fr', name: 'Stylo', description: 'Stylo bille' },
    { locale: 'en', name: 'Pen', description: 'Ballpoint pen' },
  ],
}

test.group('product_quality — missingRequiredLocales', () => {
  test('fr et en complets : rien ne manque', ({ assert }) => {
    assert.deepEqual(missingRequiredLocales(COMPLETE.translations), [])
  })

  test('une langue absente ou un champ vide manque', ({ assert }) => {
    assert.deepEqual(missingRequiredLocales([]), ['fr', 'en'])
    assert.deepEqual(
      missingRequiredLocales([
        { locale: 'fr', name: 'Stylo', description: '   ' },
        { locale: 'en', name: 'Pen', description: 'Ballpoint pen' },
      ]),
      ['fr']
    )
    assert.deepEqual(
      missingRequiredLocales([
        { locale: 'fr', name: 'Stylo', description: 'Stylo bille' },
        { locale: 'en', name: null, description: 'Ballpoint pen' },
      ]),
      ['en']
    )
  })

  test('les autres langues ne comptent pas', ({ assert }) => {
    assert.deepEqual(
      missingRequiredLocales([
        ...COMPLETE.translations,
        { locale: 'de', name: null, description: null },
      ]),
      []
    )
  })
})

test.group('product_quality — productQualityReport', () => {
  test('fiche complète : aucun manque', ({ assert }) => {
    assert.deepEqual(productQualityReport(COMPLETE), { issues: [], missingLocales: [] })
  })

  test('galerie vide : missing_image, sans doublon par variante', ({ assert }) => {
    const report = productQualityReport({
      ...COMPLETE,
      imageCount: 0,
      variants: [{ isActive: true, imageId: null }],
    })
    assert.deepEqual(report.issues, ['missing_image'])
  })

  test('variante active sans image : missing_variant_image', ({ assert }) => {
    const report = productQualityReport({
      ...COMPLETE,
      variants: [
        { isActive: true, imageId: 10 },
        { isActive: true, imageId: null },
      ],
    })
    assert.deepEqual(report.issues, ['missing_variant_image'])
  })

  test('une variante inactive sans image est ignorée', ({ assert }) => {
    const report = productQualityReport({
      ...COMPLETE,
      variants: [{ isActive: false, imageId: null }],
    })
    assert.deepEqual(report.issues, [])
  })

  test('traduction requise incomplète : missing_translation + langues', ({ assert }) => {
    const report = productQualityReport({ ...COMPLETE, translations: [COMPLETE.translations[0]] })
    assert.deepEqual(report, { issues: ['missing_translation'], missingLocales: ['en'] })
  })

  test('manques cumulés', ({ assert }) => {
    const report = productQualityReport({ imageCount: 0, variants: [], translations: [] })
    assert.deepEqual(report.issues, ['missing_image', 'missing_translation'])
  })
})

test.group('product_quality — fragments SQL', () => {
  test('missingImageSql vise la colonne donnée', ({ assert }) => {
    const sql = missingImageSql('products.id')
    assert.include(sql, 'pi.product_id = products.id')
    assert.include(sql, 'pv.is_active = true AND pv.image_id IS NULL')
  })

  test('missingTranslationSql exige nom et description en fr et en', ({ assert }) => {
    const sql = missingTranslationSql('p.id')
    assert.include(sql, "pt.locale IN ('fr', 'en')")
    assert.include(sql, 'pt.product_id = p.id')
    assert.include(sql, ') < 2)')
  })

  test('productQualityFilterSql délègue par famille', ({ assert }) => {
    assert.equal(productQualityFilterSql('missing_image', 'x.id'), missingImageSql('x.id'))
    assert.equal(
      productQualityFilterSql('missing_translation', 'x.id'),
      missingTranslationSql('x.id')
    )
  })
})

test.group('product_quality — productQualityCountsFromRow', () => {
  test('convertit les COUNT texte en nombres', ({ assert }) => {
    assert.deepEqual(
      productQualityCountsFromRow({ missing_image: '3', missing_translation: 1, total: '4' }),
      { missingImage: 3, missingTranslation: 1, total: 4 }
    )
  })

  test('aucune ligne : zéros', ({ assert }) => {
    assert.deepEqual(productQualityCountsFromRow(undefined), {
      missingImage: 0,
      missingTranslation: 0,
      total: 0,
    })
  })
})

test.group('product_quality — productQualityFilterFor', () => {
  test('images manquantes en priorité, sinon traductions', ({ assert }) => {
    assert.equal(productQualityFilterFor({ missingImage: 2 }), 'missing_image')
    assert.equal(productQualityFilterFor({ missingImage: 0 }), 'missing_translation')
    assert.equal(productQualityFilterFor({}), 'missing_translation')
    assert.equal(productQualityFilterFor({ missingImage: 'x' }), 'missing_translation')
  })
})

test.group('product_quality — publishedProductSql', () => {
  test('actif, non archivé, non rejeté', ({ assert }) => {
    const sql = publishedProductSql('p')
    assert.include(sql, 'p.is_active = true')
    assert.include(sql, "p.lifecycle_status <> 'retired'")
    assert.include(sql, 'NOT EXISTS')
    assert.include(sql, 'md.target_id = p.id')
  })
})

test.group('product_quality — formatLocaleCodes', () => {
  test('codes en majuscules séparés par des virgules', ({ assert }) => {
    assert.equal(formatLocaleCodes(['fr', 'en']), 'FR, EN')
    assert.equal(formatLocaleCodes([]), '')
  })
})

test.group('product_quality — productQualityAlertQuery', () => {
  test('filtre, et organisation visée quand elle est connue', ({ assert }) => {
    assert.equal(
      productQualityAlertQuery({ missingImage: 1, organizationId: 7 }),
      'quality=missing_image&organization=7'
    )
    assert.equal(productQualityAlertQuery({ missingImage: 0 }), 'quality=missing_translation')
    assert.equal(
      productQualityAlertQuery({ missingImage: 0, organizationId: '7' }),
      'quality=missing_translation'
    )
  })
})
