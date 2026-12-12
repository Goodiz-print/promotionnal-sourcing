import { test } from '@japa/runner'
import {
  attributeFacetBar,
  categoryTreeCounts,
  commonFilterAttributes,
  countedFacets,
  enumFacets,
  facetCountCalls,
  numericFacets,
} from '#shared/helpers/catalogue_facet_counts'
import { EMPTY_CATALOGUE_FILTERS, groupAttributeFilters } from '#shared/helpers/catalogue_filters'
import type { FacetAttributeSource } from '#shared/types/catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'
import { FILTER_REFERENTIAL } from '#tests/utils/filter_referential'

const SLUGS = ['color', 'color-shade', 'material', 'marking', 'capacity']

const callsFor = (filters: ProductDirectoryFilters) =>
  facetCountCalls(countedFacets(filters, groupAttributeFilters(filters, FILTER_REFERENTIAL), SLUGS))

const value = (id: number, attributeId: number) => ({
  id,
  attributeId,
  value: `v${id}`,
  label: `Valeur ${id}`,
  slug: `v${id}`,
  synonyms: [],
  hex: null,
  parentValueId: null,
  position: 0,
  createdAt: '2026-01-01',
  updatedAt: null,
})

const attribute = (overrides: Partial<FacetAttributeSource>): FacetAttributeSource => ({
  attributeId: 3,
  slug: 'material',
  name: 'Matière',
  type: 'enum',
  unit: null,
  position: 0,
  isDefaultVisible: true,
  isMultiple: true,
  filterMode: 'any',
  values: [],
  ranges: [],
  ...overrides,
})

test.group('Compteurs de facettes — appels au moteur', () => {
  test('sans sélection : un seul appel groupé, sans le stock', ({ assert }) => {
    assert.deepEqual(callsFor(EMPTY_CATALOGUE_FILTERS), [
      {
        excluded: null,
        fields: [
          'categoryId',
          'originZone',
          'priceMin',
          'moq',
          'supplierId',
          'certificationIds',
          'attributes.color',
          'attributes.color-shade',
          'attributes.material',
          'attributes.marking',
          'attributes.capacity',
        ],
      },
    ])
  })

  test('une facette en OU filtrée est comptée à part, sans sa sélection', ({ assert }) => {
    const calls = callsFor({
      ...EMPTY_CATALOGUE_FILTERS,
      categoryId: 1,
      originZones: ['france'],
      supplierIds: [8],
      priceFrom: 1,
      moqMax: 50,
      attributeValueIds: [30, 20],
      attributeRanges: [{ slug: 'capacity', minValue: 0, maxValue: 500 }],
    })

    assert.deepEqual(calls, [
      { excluded: null, fields: ['certificationIds', 'attributes.marking'] },
      { excluded: 'category', fields: ['categoryId'] },
      { excluded: 'origin', fields: ['originZone'] },
      { excluded: 'price', fields: ['priceMin'] },
      { excluded: 'moq', fields: ['moq'] },
      { excluded: 'supplier', fields: ['supplierId'] },
      { excluded: 'color', fields: ['attributes.color', 'attributes.color-shade'] },
      { excluded: 'attribute:material', fields: ['attributes.material'] },
      { excluded: 'attribute:capacity', fields: ['attributes.capacity'] },
    ])
  })

  test('une facette en ET (certifications, liste `all`) reste dans l’appel groupé', ({
    assert,
  }) => {
    const calls = callsFor({
      ...EMPTY_CATALOGUE_FILTERS,
      certificationIds: [7],
      attributeValueIds: [40, 41],
    })

    assert.lengthOf(calls, 1)
    assert.isNull(calls[0].excluded)
    assert.includeMembers(calls[0].fields, ['certificationIds', 'attributes.marking'])
  })

  test('prix : tranche, minimum ou plafond valent sélection', ({ assert }) => {
    const excluded = (filters: Partial<ProductDirectoryFilters>) =>
      callsFor({ ...EMPTY_CATALOGUE_FILTERS, ...filters }).map((call) => call.excluded)

    assert.deepEqual(excluded({ priceBuckets: [1] }), [null, 'price'])
    assert.deepEqual(excluded({ priceMax: 3 }), [null, 'price'])
  })

  test('slugs en double et couleur absente', ({ assert }) => {
    const facets = countedFacets(
      EMPTY_CATALOGUE_FILTERS,
      groupAttributeFilters(EMPTY_CATALOGUE_FILTERS, FILTER_REFERENTIAL),
      ['material', 'material']
    )

    assert.deepEqual(
      facets.map((facet) => facet.key),
      ['category', 'origin', 'price', 'moq', 'supplier', null, 'attribute:material']
    )
    assert.deepEqual(facetCountCalls([]), [])
  })
})

test.group('Compteurs de facettes — mise en forme', () => {
  test('attributeFacetBar : compteurs de valeurs, de tranches et de « oui »', ({ assert }) => {
    const bar = attributeFacetBar(
      [
        attribute({ values: [value(30, 3), value(31, 3)] }),
        attribute({
          attributeId: 6,
          slug: 'capacity',
          type: 'number',
          ranges: [
            { minValue: null, maxValue: 300 },
            { minValue: 300, maxValue: null },
          ],
        }),
        attribute({ attributeId: 5, slug: 'dishwasher-safe', type: 'boolean' }),
      ],
      {
        'attributes.material': { 30: 4 },
        'attributes.capacity': { 250: 2, 300: 3, 500: 1 },
        'attributes.dishwasher-safe': { 1: 6 },
      }
    )

    assert.isTrue(bar.hasCounts)
    assert.deepEqual(
      bar.attributes[0].values.map((entry) => [entry.id, entry.count]),
      [
        [30, 4],
        [31, 0],
      ]
    )
    assert.isNull(bar.attributes[0].flagCount)
    assert.deepEqual(
      bar.attributes[1].ranges.map((range) => range.count),
      [2, 4]
    )
    assert.equal(bar.attributes[2].flagCount, 6)
    assert.deepEqual(
      [bar.attributes[0].filterMode, bar.attributes[0].isMultiple, bar.attributes[0].name],
      ['any', true, 'Matière']
    )
  })

  test('attributeFacetBar sans moteur : compteurs `null`', ({ assert }) => {
    const bar = attributeFacetBar(
      [
        attribute({ values: [value(30, 3)] }),
        attribute({ slug: 'dishwasher-safe', type: 'boolean' }),
      ],
      null
    )

    assert.isFalse(bar.hasCounts)
    assert.isNull(bar.attributes[0].values[0].count)
    assert.isNull(bar.attributes[1].flagCount)
    assert.isFalse(attributeFacetBar([], {}).hasCounts)
  })

  test('numericFacets : tranches de prix et seuils de quantité, bornes incluses', ({ assert }) => {
    const facets = numericFacets({
      priceMin: { '0.5': 2, '1': 1, '4': 3, '25': 5 },
      moq: { 10: 1, 25: 2, 26: 4, 1000: 8, 5000: 16 },
    })

    assert.deepEqual(
      facets.price.buckets.map((bucket) => [bucket.minValue, bucket.maxValue, bucket.count]),
      [
        [null, 1, 2],
        [1, 3, 1],
        [3, 5, 3],
        [5, 10, 0],
        [10, 25, 0],
        [25, null, 5],
      ]
    )
    assert.deepEqual(
      facets.moq.thresholds.map((threshold) => [threshold.value, threshold.count]),
      [
        [25, 3],
        [50, 7],
        [100, 7],
        [250, 7],
        [500, 7],
        [1000, 15],
      ]
    )
    assert.isTrue(facets.price.hasCounts)
    assert.isTrue(facets.moq.hasCounts)
  })

  test('numericFacets sans moteur : mêmes entrées, compteurs `null`', ({ assert }) => {
    const facets = numericFacets(null)

    assert.lengthOf(facets.price.buckets, 6)
    assert.isTrue(facets.price.buckets.every((bucket) => bucket.count === null))
    assert.isTrue(facets.moq.thresholds.every((threshold) => threshold.count === null))
    assert.isFalse(facets.price.hasCounts)
    assert.isFalse(facets.moq.hasCounts)
  })

  test('enumFacets : « Europe » compte aussi la France, le stock n’est pas compté', ({
    assert,
  }) => {
    const facets = enumFacets({ originZone: { france: 2, europe: 3, other: 5, unknown: 9 } })

    assert.deepEqual(facets.origin, {
      counts: { france: 2, europe: 5, other: 5 },
      hasCounts: true,
    })
    assert.deepEqual(facets.stock, { counts: {}, hasCounts: false })
    assert.deepEqual(enumFacets({}).origin.counts, { france: 0, europe: 0, other: 0 })
    assert.deepEqual(enumFacets(null), {
      origin: { counts: {}, hasCounts: false },
      stock: { counts: {}, hasCounts: false },
    })
  })

  test('categoryTreeCounts : une catégorie parente compte ses sous-catégories', ({ assert }) => {
    const { categories } = FILTER_REFERENTIAL

    assert.deepEqual(categoryTreeCounts({ categoryId: { 1: 1, 2: 2, 3: 4 } }, categories), {
      // 4 n'a aucun produit : absente.
      counts: { 1: 7, 2: 6, 3: 4 },
      hasCounts: true,
    })
    assert.deepEqual(categoryTreeCounts({}, categories), { counts: {}, hasCounts: true })
    assert.deepEqual(categoryTreeCounts(null, categories), { counts: {}, hasCounts: false })
  })

  test('commonFilterAttributes : couleur, nuance puis matière, valeurs triées', ({ assert }) => {
    const common = commonFilterAttributes(
      [
        { id: 3, slug: 'material' },
        { id: 9, slug: 'capacity' },
        { id: 1, slug: 'color' },
      ],
      [
        { id: 31, attributeId: 3, position: 0 },
        { id: 30, attributeId: 3, position: 0 },
        { id: 11, attributeId: 1, position: 2 },
        { id: 10, attributeId: 1, position: 1 },
        { id: 90, attributeId: 9, position: 0 },
      ]
    )

    assert.deepEqual(
      common.map((entry) => [entry.attribute.slug, entry.values.map((own) => own.id)]),
      [
        ['color', [10, 11]],
        ['material', [30, 31]],
      ]
    )
  })
})
