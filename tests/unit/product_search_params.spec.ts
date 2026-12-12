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
  MAX_ENTITY_ID,
  MAX_FILTER_IDS,
  parseCeiling,
  parseOriginZones,
  toCeiling,
} from '#shared/helpers/product_search_params'
import { CATALOGUE_CEILING_MAX, PRICE_BUCKETS } from '#shared/types/product'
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

  test('identifiants : liste bornée, les suivants sont ignorés', ({ assert }) => {
    const many = Array.from({ length: MAX_FILTER_IDS + 5 }, (_, index) => String(index + 1))

    const ids = parsePositiveIds(many)

    assert.lengthOf(ids, MAX_FILTER_IDS)
    assert.equal(ids.at(-1), MAX_FILTER_IDS)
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
    assert.equal(parseProductSearchSort('price_desc'), 'price_desc')
    assert.equal(parseProductSearchSort('newest'), 'newest')
    assert.equal(parseProductSearchSort('moq_asc'), 'moq_asc')
    assert.equal(parseProductSearchSort('rating_desc'), 'relevance')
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
    })
  })

  test('jeton de recherche par image : un UUID, toute autre valeur est ignorée', ({ assert }) => {
    const id = '0b0f7c1e-5a52-4c7e-9d0a-2f6f3f1c9a10'
    assert.equal(parseProductDirectoryFilters({ image: id }).imageSearchId, id)
    assert.isNull(parseProductDirectoryFilters({ image: 'photo' }).imageSearchId)
    assert.isNull(parseProductDirectoryFilters({ image: [id, id] }).imageSearchId)
  })

  test('filtres : chaque paramètre est lu, les valeurs invalides écartées', ({ assert }) => {
    const filters = parseProductDirectoryFilters({
      search: ' gourde ',
      categoryId: '4',
      attributeValueIds: ['5', 'zzz'],
      attributeFlagIds: ['8', '9', 'x'],
      certificationIds: '2',
      supplierIds: ['4', 'abc', '-2', '6'],
      originZones: ['france', 'lune'],
      stockStatuses: 'in_stock',
      priceBuckets: ['0'],
      attributeRanges: 'grammage:400:',
      newOnly: 'true',
      ecoOnly: 'yes',
      priceFrom: '0.5',
      priceMax: '2.5',
      moqMax: '50.9',
      leadTimeMax: 'bientôt',
    })

    assert.equal(filters.search, 'gourde')
    assert.equal(filters.categoryId, 4)
    assert.deepEqual(filters.attributeValueIds, [5])
    assert.deepEqual(filters.certificationIds, [2])
    assert.deepEqual(filters.attributeFlagIds, [8, 9])
    // Fournisseurs : seuls les identifiants entiers positifs sont gardés.
    assert.deepEqual(filters.supplierIds, [4, 6])
    assert.deepEqual(filters.originZones, ['france'])
    assert.deepEqual(filters.stockStatuses, ['in_stock'])
    assert.deepEqual(filters.priceBuckets, [0])
    assert.deepEqual(filters.attributeRanges, [{ slug: 'grammage', minValue: 400, maxValue: null }])
    assert.isTrue(filters.newOnly)
    assert.isFalse(filters.ecoOnly)
    assert.equal(filters.priceFrom, 0.5)
    assert.equal(filters.priceMax, 2.5)
    assert.equal(filters.moqMax, 50)
    assert.isNull(filters.leadTimeMax)
  })

  test('provenance : un ancien lien `madeInEurope` est lu comme la zone Europe', ({ assert }) => {
    assert.deepEqual(parseOriginZones({}), [])
    assert.deepEqual(parseOriginZones({ madeInEurope: '1' }), ['europe'])
    assert.deepEqual(parseOriginZones({ madeInEurope: 'true' }), ['europe'])
    assert.deepEqual(parseOriginZones({ madeInEurope: '0' }), [])
    assert.deepEqual(parseOriginZones({ madeInEurope: 'false', originZones: 'other' }), ['other'])
    // Jamais de doublon quand la zone est déjà cochée.
    assert.deepEqual(parseOriginZones({ madeInEurope: '1', originZones: ['france', 'europe'] }), [
      'france',
      'europe',
    ])
    assert.deepEqual(parseProductDirectoryFilters({ madeInEurope: '1' }).originZones, ['europe'])
  })

  test('filtres retirés (techniques de marquage, tranches de quantité) : ignorés', ({ assert }) => {
    assert.deepEqual(
      parseProductDirectoryFilters({ markingTechniqueIds: ['8'], moqBuckets: ['1'] }),
      parseProductDirectoryFilters({})
    )
  })

  test('prix minimum : nombre strictement positif, sinon ignoré', ({ assert }) => {
    assert.equal(parseProductDirectoryFilters({ priceFrom: '1.5' }).priceFrom, 1.5)
    assert.isNull(parseProductDirectoryFilters({ priceFrom: '0' }).priceFrom)
    assert.isNull(parseProductDirectoryFilters({ priceFrom: 'cher' }).priceFrom)
  })

  test('plafond libre : nombre strictement positif, sinon ignoré', ({ assert }) => {
    assert.equal(parseCeiling('2'), 2)
    assert.equal(parseCeiling('0.45'), 0.45)
    assert.equal(parseCeiling(12), 12)
    assert.isNull(parseCeiling('0'))
    assert.isNull(parseCeiling('-3'))
    assert.isNull(parseCeiling(''))
    assert.isNull(parseCeiling('  '))
    assert.isNull(parseCeiling('abc'))
    assert.isNull(parseCeiling('Infinity'))
    assert.isNull(parseCeiling(undefined))
    assert.isNull(parseCeiling(['2', '3']))
  })

  test('plafond entier (quantité, jours) : arrondi à l’entier inférieur', ({ assert }) => {
    assert.equal(parseCeiling('14.9', true), 14)
    assert.isNull(parseCeiling('0.9', true))
  })

  test('plafond démesuré : ignoré (il déborderait une colonne entière)', ({ assert }) => {
    assert.equal(parseCeiling(String(CATALOGUE_CEILING_MAX), true), CATALOGUE_CEILING_MAX)
    assert.isNull(parseCeiling(String(CATALOGUE_CEILING_MAX + 1), true))
    assert.isNull(parseCeiling('99999999999', true))
    assert.isNull(parseCeiling('1e300'))
  })

  test('toCeiling valide un nombre déjà lu (réponse du modèle)', ({ assert }) => {
    assert.equal(toCeiling(2.5), 2.5)
    assert.equal(toCeiling(50.9, true), 50)
    assert.isNull(toCeiling(0))
    assert.isNull(toCeiling(-1))
    assert.isNull(toCeiling(Number.NaN))
    assert.isNull(toCeiling(Number.POSITIVE_INFINITY))
    assert.isNull(toCeiling(CATALOGUE_CEILING_MAX + 0.5))
  })

  test('identifiants : au-delà d’une clé primaire 32 bits, ignorés', ({ assert }) => {
    assert.deepEqual(parsePositiveIds([String(MAX_ENTITY_ID), '99999999999', '7']), [
      MAX_ENTITY_ID,
      7,
    ])
    assert.deepEqual(parsePositiveIds('2147483648'), [])
    assert.isNull(parseProductDirectoryFilters({ categoryId: '99999999999' }).categoryId)
  })

  test('expandedFrom : phrase d’origine d’une recherche élargie, seulement avec un terme', ({
    assert,
  }) => {
    const parsed = parseProductDirectoryFilters({
      search: 'tote bag, gourde',
      expandedFrom: '  cadeau pour un salon écolo ',
    })
    assert.equal(parsed.expandedFrom, 'cadeau pour un salon écolo')
    assert.isNull(parseProductDirectoryFilters({ expandedFrom: 'cadeau écolo' }).expandedFrom)
    assert.isNull(
      parseProductDirectoryFilters({ search: 'gourde', expandedFrom: ['a', 'b'] }).expandedFrom
    )
    assert.lengthOf(
      parseProductDirectoryFilters({ search: 'gourde', expandedFrom: 'x'.repeat(900) })
        .expandedFrom!,
      200
    )
  })
})
