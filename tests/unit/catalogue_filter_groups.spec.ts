import { test } from '@japa/runner'
import {
  EMPTY_CATALOGUE_FILTERS,
  categoryWithDescendants,
  expandOriginZones,
  groupAttributeFilters,
  isColorAttribute,
  moqThresholdOptions,
  newProductWindowMonths,
  sanitizeAttributeFilters,
} from '#shared/helpers/catalogue_filters'
import { FILTER_REFERENTIAL } from '#tests/utils/filter_referential'

test.group('Filtres du catalogue — regroupement par le référentiel', () => {
  test('isColorAttribute : famille et nuance, rien d’autre', ({ assert }) => {
    assert.isTrue(isColorAttribute('color'))
    assert.isTrue(isColorAttribute('color-shade'))
    assert.isFalse(isColorAttribute('material'))
  })

  test('les valeurs d’un même attribut forment un groupe, avec le mode de l’attribut', ({
    assert,
  }) => {
    const groups = groupAttributeFilters(
      { attributeValueIds: [30, 40, 31, 41, 30], attributeFlagIds: [] },
      FILTER_REFERENTIAL
    )

    assert.deepEqual(groups.values, [
      { slug: 'material', mode: 'any', valueIds: [30, 31] },
      { slug: 'marking', mode: 'all', valueIds: [40, 41] },
    ])
    assert.isNull(groups.color)
    assert.deepEqual(groups.unknownValueIds, [])
    assert.deepEqual(groups.flagSlugs, [])
  })

  test('familles et nuances de couleur : un seul groupe, hors des groupes d’attributs', ({
    assert,
  }) => {
    const groups = groupAttributeFilters(
      { attributeValueIds: [10, 20, 11], attributeFlagIds: [] },
      FILTER_REFERENTIAL
    )

    assert.deepEqual(groups.color, { familyIds: [10, 11], shadeIds: [20] })
    assert.deepEqual(groups.values, [])
  })

  test('une valeur inconnue reste une contrainte à part', ({ assert }) => {
    const groups = groupAttributeFilters(
      { attributeValueIds: [30, 999, 998], attributeFlagIds: [] },
      FILTER_REFERENTIAL
    )

    assert.deepEqual(groups.values, [{ slug: 'material', mode: 'any', valueIds: [30] }])
    assert.deepEqual(groups.unknownValueIds, [999, 998])
  })

  test('un oui / non est désigné par le slug de son attribut', ({ assert }) => {
    const groups = groupAttributeFilters(
      // 3 : attribut à liste, 777 : inconnu — ni l'un ni l'autre n'est un oui / non.
      { attributeValueIds: [], attributeFlagIds: [5, 5, 3, 777] },
      FILTER_REFERENTIAL
    )

    assert.deepEqual(groups.flagSlugs, ['dishwasher-safe'])
  })

  test('sanitizeAttributeFilters écarte tranche et oui / non d’un attribut inconnu', ({
    assert,
  }) => {
    const filters = sanitizeAttributeFilters(
      {
        ...EMPTY_CATALOGUE_FILTERS,
        attributeValueIds: [30, 999],
        attributeFlagIds: [5, 3, 777, 5],
        attributeRanges: [
          { slug: 'capacity', minValue: 0, maxValue: 500 },
          { slug: 'inconnu', minValue: 1, maxValue: null },
        ],
      },
      FILTER_REFERENTIAL
    )

    assert.deepEqual(filters.attributeFlagIds, [5])
    assert.deepEqual(filters.attributeRanges, [{ slug: 'capacity', minValue: 0, maxValue: 500 }])
    // Les valeurs inconnues sont gardées : elles ne doivent jamais élargir les résultats.
    assert.deepEqual(filters.attributeValueIds, [30, 999])
  })
})

test.group('Filtres du catalogue — catégorie, provenance, réglages', () => {
  test('categoryWithDescendants : la catégorie et toute sa descendance', ({ assert }) => {
    const { categories } = FILTER_REFERENTIAL

    assert.deepEqual(categoryWithDescendants(1, categories), [1, 2, 3])
    assert.deepEqual(categoryWithDescendants(2, categories), [2, 3])
    assert.deepEqual(categoryWithDescendants(4, categories), [4])
    assert.deepEqual(categoryWithDescendants(null, categories), [])
    // Catégorie absente du référentiel : rendue seule.
    assert.deepEqual(categoryWithDescendants(99, categories), [99])
  })

  test('categoryWithDescendants ne boucle pas sur un cycle', ({ assert }) => {
    const cycle = new Map([
      [1, { id: 1, parentId: 2 }],
      [2, { id: 2, parentId: 1 }],
    ])
    assert.deepEqual(categoryWithDescendants(1, cycle), [1, 2])
  })

  test('expandOriginZones : l’Europe inclut la France', ({ assert }) => {
    assert.deepEqual(expandOriginZones([]), [])
    assert.deepEqual(expandOriginZones(['france']), ['france'])
    assert.deepEqual(expandOriginZones(['europe']), ['europe', 'france'])
    assert.deepEqual(expandOriginZones(['france', 'europe']), ['france', 'europe'])
    assert.deepEqual(expandOriginZones(['other', 'europe']), ['other', 'europe', 'france'])
  })

  test('newProductWindowMonths : entier d’au moins 1, sinon 6 mois', ({ assert }) => {
    assert.equal(newProductWindowMonths(undefined), 6)
    assert.equal(newProductWindowMonths(12), 12)
    assert.equal(newProductWindowMonths(3.9), 3)
    assert.equal(newProductWindowMonths(0), 6)
    assert.equal(newProductWindowMonths(-2), 6)
    assert.equal(newProductWindowMonths(Number.NaN), 6)
  })

  test('moqThresholdOptions garde le plafond posé hors liste, trié', ({ assert }) => {
    assert.deepEqual(moqThresholdOptions([25, 50, 100], null), [25, 50, 100])
    assert.deepEqual(moqThresholdOptions([25, 50, 100], 50), [25, 50, 100])
    assert.deepEqual(moqThresholdOptions([25, 50, 100], 60), [25, 50, 60, 100])
  })
})
