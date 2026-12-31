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
  productQualityAggregateColumns,
  productQualityAnyFlagSql,
  productQualityFlagColumns,
  REQUIRED_CATEGORY_ATTRIBUTES_CTE,
  requiredCategoryAttributesSql,
  missingRequiredFromFacets,
  presentAttributeIds,
  formatList,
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

  test('requiredCategoryAttributesSql : toutes les catégories, lien le plus proche', ({
    assert,
  }) => {
    const sql = requiredCategoryAttributesSql()
    assert.include(sql, 'WITH RECURSIVE chain')
    assert.include(sql, 'DISTINCT ON (chain.category_id, ca.attribute_id)')
    assert.include(sql, 'ORDER BY chain.category_id, ca.attribute_id, chain.depth')
    assert.include(sql, 'links.is_required_for_publication = true')
    assert.include(sql, 'chain.depth < 10')
    // Non corrélé : aucune référence à un produit.
    assert.notInclude(sql, 'product')
  })

  test('missingRequiredAttributeIdsSql lit le CTE pour la catégorie du produit', ({ assert }) => {
    const sql = missingRequiredAttributeIdsSql('p.id')
    assert.include(sql, `JOIN ${REQUIRED_CATEGORY_ATTRIBUTES_CTE} rca`)
    assert.include(sql, 'rca.category_id = pc.category_id')
    assert.include(sql, 'WHERE pc.id = p.id')
    assert.include(sql, 'pa.product_id = p.id AND pa.attribute_id = rca.attribute_id')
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

  test('productQualityFlagColumns : évalue les familles demandées, false pour les autres', ({
    assert,
  }) => {
    assert.deepEqual(productQualityFlagColumns(['missing_image', 'missing_origin'], 'p.id'), [
      `(${missingImageSql('p.id')}) AS missing_image`,
      'false AS missing_translation',
      'false AS missing_required_attribute',
      `(${missingOriginSql('p.id')}) AS missing_origin`,
    ])
  })

  test('productQualityAnyFlagSql : OU des drapeaux, faux sans famille', ({ assert }) => {
    assert.equal(
      productQualityAnyFlagSql(['missing_image', 'missing_origin'], 'f'),
      '(f.missing_image OR f.missing_origin)'
    )
    assert.equal(productQualityAnyFlagSql([], 'f'), 'false')
  })

  test('productQualityAggregateColumns : compte les drapeaux, total sur les familles données', ({
    assert,
  }) => {
    assert.deepEqual(productQualityAggregateColumns(['missing_image'], 'f'), [
      'COUNT(*) FILTER (WHERE f.missing_image) AS missing_image',
      'COUNT(*) FILTER (WHERE f.missing_translation) AS missing_translation',
      'COUNT(*) FILTER (WHERE f.missing_required_attribute) AS missing_required_attribute',
      'COUNT(*) FILTER (WHERE f.missing_origin) AS missing_origin',
      'COUNT(*) FILTER (WHERE (f.missing_image)) AS total',
    ])
  })
})

test.group('product_quality — caractéristiques obligatoires (facettes)', () => {
  const facets = [
    { attributeId: 1, slug: 'capacity', name: 'Contenance', isRequiredForPublication: true },
    { attributeId: 2, slug: 'color', name: 'Couleur', isRequiredForPublication: false },
    { attributeId: 3, slug: 'cap-type', name: null, isRequiredForPublication: true },
  ]

  test('missingRequiredFromFacets : obligatoires non renseignées seulement', ({ assert }) => {
    assert.deepEqual(missingRequiredFromFacets(facets, [3]), [
      { attributeId: 1, slug: 'capacity', name: 'Contenance' },
    ])
    assert.deepEqual(missingRequiredFromFacets(facets, new Set([1, 3])), [])
    assert.lengthOf(missingRequiredFromFacets(facets, []), 2)
  })

  test('presentAttributeIds réunit les attributs de plusieurs listes', ({ assert }) => {
    assert.deepEqual(
      [...presentAttributeIds([{ attributeId: 1 }, { attributeId: 2 }], [{ attributeId: 2 }])],
      [1, 2]
    )
    assert.equal(presentAttributeIds().size, 0)
  })
})

test.group('product_quality — formatList', () => {
  test('énumération dans la langue, virgules en repli', ({ assert }) => {
    assert.equal(formatList(['A', 'B', 'C'], 'fr'), 'A, B et C')
    assert.equal(formatList(['A', 'B'], 'en'), 'A and B')
    assert.equal(formatList(['A'], 'fr'), 'A')
    assert.equal(formatList(['A', 'B'], 'pas une langue !'), 'A, B')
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
