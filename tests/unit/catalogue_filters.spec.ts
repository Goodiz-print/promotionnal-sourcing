import { test } from '@japa/runner'
import {
  EMPTY_CATALOGUE_FILTERS,
  catalogueQuery,
  countActiveFilters,
  pickCeilings,
} from '#shared/helpers/catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'

const NO_FILTERS: ProductDirectoryFilters = {
  search: null,
  categoryId: null,
  attributeValueIds: [],
  attributeFlagIds: [],
  certificationIds: [],
  supplierIds: [],
  originZones: [],
  stockStatuses: [],
  priceBuckets: [],
  attributeRanges: [],
  newOnly: false,
  ecoOnly: false,
  priceFrom: null,
  priceMax: null,
  moqMax: null,
  leadTimeMax: null,
  imageSearchId: null,
  expandedFrom: null,
}

test.group('countActiveFilters', () => {
  test('aucun filtre posé : zéro', ({ assert }) => {
    assert.equal(countActiveFilters(NO_FILTERS), 0)
  })

  test('le terme cherché ne compte pas pour un filtre', ({ assert }) => {
    assert.equal(countActiveFilters({ ...NO_FILTERS, search: 'mug' }), 0)
  })

  test('compte la catégorie et chaque interrupteur actif', ({ assert }) => {
    const filters = { ...NO_FILTERS, categoryId: 3, newOnly: true, ecoOnly: true }
    assert.equal(countActiveFilters(filters), 3)
  })

  test('compte chaque valeur cochée de chaque facette', ({ assert }) => {
    const filters: ProductDirectoryFilters = {
      ...NO_FILTERS,
      attributeValueIds: [1, 2],
      certificationIds: [4],
      attributeFlagIds: [7, 8],
      originZones: ['france'],
      stockStatuses: ['in_stock'],
      priceBuckets: [0, 1],
      attributeRanges: [{ slug: 'capacity', minValue: 0, maxValue: 500 }],
    }
    assert.equal(countActiveFilters(filters), 10)
  })

  test('compte chaque plafond libre posé', ({ assert }) => {
    assert.equal(countActiveFilters({ ...NO_FILTERS, priceMax: 2 }), 1)
    assert.equal(countActiveFilters({ ...NO_FILTERS, priceMax: 2, moqMax: 50, leadTimeMax: 14 }), 3)
    assert.equal(countActiveFilters({ ...NO_FILTERS, priceFrom: 1, priceMax: 2 }), 2)
  })
})

test.group('Filtres du catalogue — plafonds et URL', () => {
  test('EMPTY_CATALOGUE_FILTERS ne pose aucun filtre', ({ assert }) => {
    assert.deepEqual(EMPTY_CATALOGUE_FILTERS, NO_FILTERS)
  })

  test('pickCeilings ne garde que les plafonds libres', ({ assert }) => {
    const filters = { ...NO_FILTERS, categoryId: 3, priceMax: 2, leadTimeMax: 10 }
    assert.deepEqual(pickCeilings(filters), { priceMax: 2, moqMax: null, leadTimeMax: 10 })
  })

  test('catalogueQuery : seuls les filtres posés apparaissent', ({ assert }) => {
    const defined = (query: object) =>
      Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined))

    assert.deepEqual(defined(catalogueQuery(NO_FILTERS)), {})
    assert.deepEqual(
      defined(
        catalogueQuery(
          {
            ...NO_FILTERS,
            search: 'mug céramique',
            categoryId: 3,
            originZones: ['france', 'europe'],
            attributeFlagIds: [9],
            attributeRanges: [{ slug: 'capacity', minValue: 0, maxValue: null }],
            ecoOnly: true,
            priceFrom: 1,
            priceMax: 2,
            moqMax: 50,
            leadTimeMax: 14,
          },
          'price_asc'
        )
      ),
      {
        search: 'mug céramique',
        categoryId: 3,
        originZones: ['france', 'europe'],
        attributeFlagIds: [9],
        attributeRanges: ['capacity:0:'],
        ecoOnly: 'true',
        priceFrom: 1,
        priceMax: 2,
        moqMax: 50,
        leadTimeMax: 14,
        sort: 'price_asc',
      }
    )
  })

  test('catalogueQuery : le tri par défaut reste hors de l’URL', ({ assert }) => {
    assert.isUndefined(catalogueQuery({ ...NO_FILTERS, search: 'mug' }, 'relevance').sort)
  })

  test('catalogueQuery porte la phrase d’origine d’une recherche élargie, jamais sans terme', ({
    assert,
  }) => {
    const expanded = { ...EMPTY_CATALOGUE_FILTERS, search: 'gourde, carnet', expandedFrom: 'écolo' }
    assert.equal(catalogueQuery(expanded).expandedFrom, 'écolo')
    assert.isUndefined(catalogueQuery({ ...expanded, search: null }).expandedFrom)
    assert.isUndefined(catalogueQuery(EMPTY_CATALOGUE_FILTERS).expandedFrom)
  })
})
