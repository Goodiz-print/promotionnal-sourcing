import { test } from '@japa/runner'
import {
  parseAttributeRanges,
  parseBucketIndexes,
  parseEnumValues,
  parsePage,
  parsePositiveIds,
  parseProductDirectoryFilters,
  parseProductSearchSort,
  parseSearchTerm,
} from '#shared/helpers/product_search_params'
import { PRICE_BUCKETS } from '#shared/types/product'
import { SEARCH_MAX_QUERY_LENGTH } from '#shared/types/search'

test.group('Paramètres du catalogue — lecture tolérante', () => {
  test('terme : espaces retirés, vide ou non textuel → null, longueur bornée', ({ assert }) => {
    assert.equal(parseSearchTerm('  mug céramique '), 'mug céramique')
    assert.isNull(parseSearchTerm('   '))
    assert.isNull(parseSearchTerm(undefined))
    assert.isNull(parseSearchTerm(['a', 'b']))
    assert.lengthOf(parseSearchTerm('a'.repeat(500))!, SEARCH_MAX_QUERY_LENGTH)
  })

  test('identifiants : unique ou répété, seuls les entiers positifs sont gardés', ({ assert }) => {
    assert.deepEqual(parsePositiveIds('7'), [7])
    assert.deepEqual(parsePositiveIds(['3', 'x', '-2', '0', '9']), [3, 9])
    assert.deepEqual(parsePositiveIds(undefined), [])
  })

  test('enum : toute valeur hors de la liste fermée est ignorée', ({ assert }) => {
    assert.deepEqual(parseEnumValues(['france', 'mars', 'europe'], ['france', 'europe']), [
      'france',
      'europe',
    ])
    assert.deepEqual(parseEnumValues(undefined, ['france']), [])
  })

  test('buckets : index valides dédoublonnés, hors bornes ignorés', ({ assert }) => {
    assert.deepEqual(parseBucketIndexes(['1', '1', '0', '-1', 'x', '999'], PRICE_BUCKETS), [1, 0])
  })

  test('tranches d’attributs : slug:min:max, borne vide ouverte', ({ assert }) => {
    assert.deepEqual(parseAttributeRanges(['grammage:400:600', 'contenance::500']), [
      { slug: 'grammage', minValue: 400, maxValue: 600 },
      { slug: 'contenance', minValue: null, maxValue: 500 },
    ])
  })

  test('tranches d’attributs : entrées malformées ignorées', ({ assert }) => {
    assert.deepEqual(
      parseAttributeRanges(['grammage::', 'Bad Slug:1:2', 'grammage:a:2', 'grammage:1', 'x:1:2:3']),
      []
    )
  })

  test('tri : valeur connue gardée, sinon pertinence', ({ assert }) => {
    assert.equal(parseProductSearchSort('price_asc'), 'price_asc')
    assert.equal(parseProductSearchSort('newest'), 'newest')
    assert.equal(parseProductSearchSort('moq_asc'), 'moq_asc')
    assert.equal(parseProductSearchSort('price_desc'), 'relevance')
    assert.equal(parseProductSearchSort(undefined), 'relevance')
  })

  test('page : entier ≥ 1, sinon 1', ({ assert }) => {
    assert.equal(parsePage('3'), 3)
    assert.equal(parsePage('0'), 1)
    assert.equal(parsePage('abc'), 1)
    assert.equal(parsePage(undefined), 1)
  })

  test('filtres : query string vide → aucun filtre', ({ assert }) => {
    assert.deepEqual(parseProductDirectoryFilters({}), {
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
    })
  })

  test('filtres : chaque paramètre est lu, les valeurs invalides écartées', ({ assert }) => {
    const filters = parseProductDirectoryFilters({
      search: ' gourde ',
      categoryId: '4',
      madeInEurope: 'true',
      attributeValueIds: ['5', 'zzz'],
      certificationIds: '2',
      markingTechniqueIds: ['8', '9'],
      originZones: ['france', 'lune'],
      stockStatuses: 'in_stock',
      priceBuckets: ['0'],
      moqBuckets: ['1'],
      attributeRanges: 'grammage:400:',
      newOnly: 'true',
      ecoOnly: 'yes',
    })

    assert.equal(filters.search, 'gourde')
    assert.equal(filters.categoryId, 4)
    assert.isTrue(filters.madeInEurope)
    assert.deepEqual(filters.attributeValueIds, [5])
    assert.deepEqual(filters.certificationIds, [2])
    assert.deepEqual(filters.markingTechniqueIds, [8, 9])
    assert.deepEqual(filters.originZones, ['france'])
    assert.deepEqual(filters.stockStatuses, ['in_stock'])
    assert.deepEqual(filters.priceBuckets, [0])
    assert.deepEqual(filters.moqBuckets, [1])
    assert.deepEqual(filters.attributeRanges, [{ slug: 'grammage', minValue: 400, maxValue: null }])
    assert.isTrue(filters.newOnly)
    assert.isFalse(filters.ecoOnly)
  })
})
