import { test } from '@japa/runner'
import {
  adminProductQualityStats,
  formatLocaleCodes,
  missingAttributeLabels,
  missingOriginSql,
  missingRequiredAttributeIdsSql,
  missingRequiredAttributeSlugsSql,
  missingRequiredAttributeSql,
  productQualityAlertLines,
  productQualityAnySql,
  productQualityCountColumns,
  stringListOf,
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
  originCountry: 'FR',
  originZone: 'france',
  missingAttributes: [],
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
    assert.deepEqual(productQualityReport(COMPLETE), {
      issues: [],
      missingLocales: [],
      missingAttributes: [],
    })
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
    assert.deepEqual(report, {
      issues: ['missing_translation'],
      missingLocales: ['en'],
      missingAttributes: [],
    })
  })

  test('caractéristique obligatoire manquante : missing_required_attribute + noms', ({
    assert,
  }) => {
    const report = productQualityReport({ ...COMPLETE, missingAttributes: ['Contenance'] })
    assert.deepEqual(report, {
      issues: ['missing_required_attribute'],
      missingLocales: [],
      missingAttributes: ['Contenance'],
    })
  })

  test("ni pays ni zone : missing_origin ; l'un des deux suffit", ({ assert }) => {
    const unknown = { ...COMPLETE, originCountry: null, originZone: null }
    assert.deepEqual(productQualityReport(unknown).issues, ['missing_origin'])
    assert.deepEqual(productQualityReport({ ...unknown, originCountry: 'DE' }).issues, [])
    assert.deepEqual(productQualityReport({ ...unknown, originZone: 'europe' }).issues, [])
    assert.deepEqual(productQualityReport({ ...unknown, originCountry: '  ' }).issues, [
      'missing_origin',
    ])
  })

  test('manques cumulés, dans l’ordre des familles', ({ assert }) => {
    const report = productQualityReport({
      imageCount: 0,
      variants: [],
      translations: [],
      originCountry: null,
      originZone: null,
      missingAttributes: ['cap-type'],
    })
    assert.deepEqual(report.issues, [
      'missing_image',
      'missing_translation',
      'missing_required_attribute',
      'missing_origin',
    ])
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

  test('missingOriginSql : ni pays ni zone', ({ assert }) => {
    const sql = missingOriginSql('p.id')
    assert.include(sql, 'po.id = p.id')
    assert.include(sql, "btrim(coalesce(po.origin_country, '')) = ''")
    assert.include(sql, 'po.origin_zone IS NULL')
  })

  test('missingRequiredAttributeIdsSql remonte les ancêtres, lien le plus proche', ({ assert }) => {
    const sql = missingRequiredAttributeIdsSql('p.id')
    assert.include(sql, 'WITH RECURSIVE chain')
    assert.include(sql, 'WHERE pc.id = p.id')
    assert.include(sql, 'DISTINCT ON (ca.attribute_id)')
    assert.include(sql, 'ORDER BY ca.attribute_id, chain.depth')
    assert.include(sql, 'links.is_required_for_publication = true')
    assert.include(sql, 'pa.product_id = p.id')
    assert.include(sql, 'chain.depth < 10')
  })

  test('missingRequiredAttributeSql et missingRequiredAttributeSlugsSql enveloppent la requête', ({
    assert,
  }) => {
    const ids = missingRequiredAttributeIdsSql('p.id')
    assert.equal(missingRequiredAttributeSql('p.id'), `EXISTS (${ids})`)
    assert.include(missingRequiredAttributeSlugsSql('p.id'), `a.id IN (${ids})`)
    assert.match(missingRequiredAttributeSlugsSql('p.id'), /^ARRAY\(SELECT a\.slug/)
  })

  test('productQualityFilterSql délègue par famille', ({ assert }) => {
    assert.equal(productQualityFilterSql('missing_image', 'x.id'), missingImageSql('x.id'))
    assert.equal(
      productQualityFilterSql('missing_translation', 'x.id'),
      missingTranslationSql('x.id')
    )
    assert.equal(
      productQualityFilterSql('missing_required_attribute', 'x.id'),
      missingRequiredAttributeSql('x.id')
    )
    assert.equal(productQualityFilterSql('missing_origin', 'x.id'), missingOriginSql('x.id'))
  })

  test('productQualityAnySql : OU des familles, faux sans famille', ({ assert }) => {
    assert.equal(
      productQualityAnySql(['missing_image', 'missing_origin'], 'x.id'),
      `(${missingImageSql('x.id')} OR ${missingOriginSql('x.id')})`
    )
    assert.equal(productQualityAnySql([], 'x.id'), 'false')
  })

  test('productQualityCountColumns : une colonne par famille, total sur les familles données', ({
    assert,
  }) => {
    const columns = productQualityCountColumns(['missing_image'], 'p.id')
    assert.lengthOf(columns, 5)
    assert.match(columns[0], / AS missing_image$/)
    assert.match(columns[2], / AS missing_required_attribute$/)
    assert.match(columns[3], / AS missing_origin$/)
    assert.equal(
      columns[4],
      `COUNT(*) FILTER (WHERE ${productQualityAnySql(['missing_image'], 'p.id')}) AS total`
    )
  })
})

test.group('product_quality — productQualityCountsFromRow', () => {
  test('convertit les COUNT texte en nombres', ({ assert }) => {
    assert.deepEqual(
      productQualityCountsFromRow({
        missing_image: '3',
        missing_translation: 1,
        missing_required_attribute: '2',
        missing_origin: 5,
        total: '7',
      }),
      {
        missingImage: 3,
        missingTranslation: 1,
        missingRequiredAttribute: 2,
        missingOrigin: 5,
        total: 7,
      }
    )
  })

  test('aucune ligne : zéros', ({ assert }) => {
    assert.deepEqual(productQualityCountsFromRow(undefined), {
      missingImage: 0,
      missingTranslation: 0,
      missingRequiredAttribute: 0,
      missingOrigin: 0,
      total: 0,
    })
  })
})

test.group('product_quality — adminProductQualityStats', () => {
  test('recopie les compteurs, ou null partout sans calcul', ({ assert }) => {
    assert.deepEqual(
      adminProductQualityStats({
        missingImage: 1,
        missingTranslation: 2,
        missingRequiredAttribute: 3,
        missingOrigin: 4,
        total: 5,
      }),
      {
        productsMissingImage: 1,
        productsMissingTranslation: 2,
        productsMissingRequiredAttribute: 3,
        productsMissingOrigin: 4,
        productsWithQualityIssues: 5,
      }
    )
    assert.deepEqual(adminProductQualityStats(null), {
      productsMissingImage: null,
      productsMissingTranslation: null,
      productsMissingRequiredAttribute: null,
      productsMissingOrigin: null,
      productsWithQualityIssues: null,
    })
  })
})

test.group('product_quality — productQualityAlertLines', () => {
  test('familles non nulles, dans l’ordre des filtres', ({ assert }) => {
    assert.deepEqual(
      productQualityAlertLines({
        missingImage: 0,
        missingTranslation: 2,
        missingRequiredAttribute: 0,
        missingOrigin: 1,
        total: 3,
      }),
      [
        { filter: 'missing_translation', key: 'missingTranslation', count: 2 },
        { filter: 'missing_origin', key: 'missingOrigin', count: 1 },
      ]
    )
  })
})

test.group('product_quality — stringListOf et missingAttributeLabels', () => {
  test('stringListOf garde les chaînes d’un tableau, [] sinon', ({ assert }) => {
    assert.deepEqual(stringListOf(['a', 2, 'b', null]), ['a', 'b'])
    assert.deepEqual(stringListOf(null), [])
    assert.deepEqual(stringListOf('a'), [])
  })

  test('missingAttributeLabels : nom traduit, slug à défaut', ({ assert }) => {
    assert.deepEqual(
      missingAttributeLabels([
        { attributeId: 1, slug: 'capacity', name: 'Contenance' },
        { attributeId: 2, slug: 'cap-type', name: null },
      ]),
      ['Contenance', 'cap-type']
    )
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
