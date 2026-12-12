import { test } from '@japa/runner'
import { attributeFacetKey, toEngineFilter } from '#shared/helpers/catalogue_engine_filter'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import type { CatalogueFilterContext } from '#shared/types/catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'
import { FILTER_REFERENTIAL } from '#tests/utils/filter_referential'

const CONTEXT: CatalogueFilterContext = {
  referential: FILTER_REFERENTIAL,
  newProductsSince: 1_700_000_000,
}

const FILTERS: ProductDirectoryFilters = {
  ...EMPTY_CATALOGUE_FILTERS,
  search: 'mug',
  categoryId: 1,
  attributeValueIds: [30, 31, 40, 41, 10, 20, 999],
  attributeFlagIds: [5],
  certificationIds: [7],
  supplierIds: [8],
  originZones: ['europe'],
  stockStatuses: ['in_stock'],
  priceBuckets: [0, 2],
  attributeRanges: [{ slug: 'capacity', minValue: 0, maxValue: 500 }],
  newOnly: true,
  ecoOnly: true,
  priceFrom: 0.5,
  priceMax: 4,
  moqMax: 100,
  leadTimeMax: 14,
}

test.group('Filtre du moteur — traduction unique des filtres du catalogue', () => {
  test('attributeFacetKey : les deux niveaux de couleur sont une seule facette', ({ assert }) => {
    assert.equal(attributeFacetKey('color'), 'color')
    assert.equal(attributeFacetKey('color-shade'), 'color')
    assert.equal(attributeFacetKey('material'), 'attribute:material')
  })

  test('aucun filtre : filtre du moteur vide', ({ assert }) => {
    assert.deepEqual(toEngineFilter(EMPTY_CATALOGUE_FILTERS, CONTEXT), {
      categoryIds: [],
      attributeGroups: [],
      color: null,
      attributeValueIds: [],
      attributeFlags: [],
      attributeRanges: [],
      certificationIds: [],
      supplierIds: [],
      originZones: [],
      stockStatuses: [],
      priceRanges: [],
      priceFrom: null,
      priceMax: null,
      moqMax: null,
      leadTimeMax: null,
      releasedAfter: null,
      isEco: false,
    })
  })

  test('tous les filtres : catégories descendantes, groupes, Europe ⊃ France, nouveautés', ({
    assert,
  }) => {
    assert.deepEqual(toEngineFilter(FILTERS, CONTEXT), {
      categoryIds: [1, 2, 3],
      attributeGroups: [
        { slug: 'material', mode: 'any', valueIds: [30, 31] },
        { slug: 'marking', mode: 'all', valueIds: [40, 41] },
      ],
      color: { familyIds: [10], shadeIds: [20] },
      attributeValueIds: [999],
      attributeFlags: ['dishwasher-safe'],
      attributeRanges: [{ slug: 'capacity', min: 0, max: 500 }],
      certificationIds: [7],
      supplierIds: [8],
      originZones: ['europe', 'france'],
      stockStatuses: ['in_stock'],
      priceRanges: [
        { min: null, max: 1 },
        { min: 3, max: 5 },
      ],
      priceFrom: 0.5,
      priceMax: 4,
      moqMax: 100,
      leadTimeMax: 14,
      releasedAfter: 1_700_000_000,
      isEco: true,
    })
  })

  test('une facette exclue perd sa sélection, et elle seule', ({ assert }) => {
    const full = toEngineFilter(FILTERS, CONTEXT)

    assert.deepEqual(toEngineFilter(FILTERS, CONTEXT, 'category'), { ...full, categoryIds: [] })
    assert.deepEqual(toEngineFilter(FILTERS, CONTEXT, 'origin'), { ...full, originZones: [] })
    assert.deepEqual(toEngineFilter(FILTERS, CONTEXT, 'supplier'), { ...full, supplierIds: [] })
    assert.deepEqual(toEngineFilter(FILTERS, CONTEXT, 'moq'), { ...full, moqMax: null })
    assert.deepEqual(toEngineFilter(FILTERS, CONTEXT, 'color'), { ...full, color: null })
    // Prix : tranches, minimum et plafond sont une seule facette.
    assert.deepEqual(toEngineFilter(FILTERS, CONTEXT, 'price'), {
      ...full,
      priceRanges: [],
      priceFrom: null,
      priceMax: null,
    })
  })

  test('facette d’attribut exclue : ses valeurs et ses tranches, pas celles des autres', ({
    assert,
  }) => {
    const full = toEngineFilter(FILTERS, CONTEXT)

    assert.deepEqual(toEngineFilter(FILTERS, CONTEXT, 'attribute:material'), {
      ...full,
      attributeGroups: [{ slug: 'marking', mode: 'all', valueIds: [40, 41] }],
    })
    assert.deepEqual(toEngineFilter(FILTERS, CONTEXT, 'attribute:capacity'), {
      ...full,
      attributeRanges: [],
    })
  })
})
