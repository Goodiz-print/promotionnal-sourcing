import { test } from '@japa/runner'
import { countActiveFilters } from '#shared/helpers/catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'

const NO_FILTERS: ProductDirectoryFilters = {
  search: null,
  categoryId: null,
  madeInEurope: false,
  attributeValueIds: [],
  certificationIds: [],
  markingTechniqueIds: [],
  originZones: [],
  stockStatuses: [],
  priceBuckets: [],
  moqBuckets: [],
  attributeRanges: [],
  newOnly: false,
  ecoOnly: false,
}

test.group('countActiveFilters', () => {
  test('aucun filtre posé : zéro', ({ assert }) => {
    assert.equal(countActiveFilters(NO_FILTERS), 0)
  })

  test('le terme cherché ne compte pas pour un filtre', ({ assert }) => {
    assert.equal(countActiveFilters({ ...NO_FILTERS, search: 'mug' }), 0)
  })

  test('compte la catégorie et chaque interrupteur actif', ({ assert }) => {
    const filters = { ...NO_FILTERS, categoryId: 3, madeInEurope: true, ecoOnly: true }
    assert.equal(countActiveFilters(filters), 3)
  })

  test('compte chaque valeur cochée de chaque facette', ({ assert }) => {
    const filters: ProductDirectoryFilters = {
      ...NO_FILTERS,
      attributeValueIds: [1, 2],
      certificationIds: [4],
      markingTechniqueIds: [7, 8],
      originZones: ['france'],
      stockStatuses: ['in_stock'],
      priceBuckets: [0],
      moqBuckets: [1],
      attributeRanges: [{ slug: 'capacity', minValue: 0, maxValue: 500 }],
    }
    assert.equal(countActiveFilters(filters), 10)
  })
})
