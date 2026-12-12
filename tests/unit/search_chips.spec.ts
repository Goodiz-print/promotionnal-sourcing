import { test } from '@japa/runner'
import {
  baseParamName,
  buildFilterChips,
  catalogueUrlWithoutChip,
  catalogueUrlWithoutFilters,
  relaxationVariants,
  withoutChip,
} from '#shared/helpers/search_chips'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'
import type { SearchFilterChipType, SearchFilterLabels } from '#shared/types/search_interpretation'

const LABELS: SearchFilterLabels = {
  categories: { 1: 'Mugs' },
  attributeValues: { 10: 'Céramique' },
  attributeFlags: { 70: 'Passe au lave-vaisselle' },
  certifications: { 30: 'OEKO-TEX' },
  suppliers: { 50: 'Atelier du Nord' },
}

const FILTERS: ProductDirectoryFilters = {
  ...EMPTY_CATALOGUE_FILTERS,
  search: 'mug',
  categoryId: 1,
  priceMax: 2,
  moqMax: 50,
  leadTimeMax: 14,
  originZones: ['france', 'europe'],
  attributeValueIds: [10, 11],
  certificationIds: [30],
  supplierIds: [50, 51],
  ecoOnly: true,
}

const chipOf = (kind: string, chips: SearchFilterChipType[], value: string | null = null) =>
  chips.find((chip) => chip.kind === kind && chip.value === value)!

test.group('Pastilles de filtres — helpers', () => {
  test('buildFilterChips : une pastille par filtre posé, dans un ordre stable', ({ assert }) => {
    const chips = buildFilterChips(FILTERS, LABELS)

    assert.deepEqual(
      chips.map((chip) => [chip.kind, chip.param, chip.value, chip.label, chip.amount]),
      [
        ['category', 'categoryId', null, 'Mugs', null],
        ['priceMax', 'priceMax', null, null, 2],
        ['moqMax', 'moqMax', null, null, 50],
        ['leadTimeMax', 'leadTimeMax', null, null, 14],
        ['originZone', 'originZones', 'france', null, null],
        ['originZone', 'originZones', 'europe', null, null],
        ['attributeValue', 'attributeValueIds', '10', 'Céramique', null],
        // Entité sans libellé (supprimée) : la pastille reste, pour pouvoir la retirer.
        ['attributeValue', 'attributeValueIds', '11', null, null],
        ['certification', 'certificationIds', '30', 'OEKO-TEX', null],
        ['supplier', 'supplierIds', '50', 'Atelier du Nord', null],
        // Fiche masquée : pas de nom, la pastille reste retirable.
        ['supplier', 'supplierIds', '51', null, null],
        ['eco', 'ecoOnly', null, null, null],
      ]
    )
  })

  test('buildFilterChips : aucun filtre, aucune pastille (le terme n’en est pas une)', ({
    assert,
  }) => {
    assert.deepEqual(buildFilterChips({ ...EMPTY_CATALOGUE_FILTERS, search: 'mug' }, LABELS), [])
  })

  test('buildFilterChips ignore les filtres sans pastille (stock, tranches, nouveautés)', ({
    assert,
  }) => {
    const chips = buildFilterChips(
      {
        ...EMPTY_CATALOGUE_FILTERS,
        stockStatuses: ['in_stock'],
        priceBuckets: [0],
        newOnly: true,
      },
      LABELS
    )
    assert.deepEqual(chips, [])
  })

  test('buildFilterChips : prix minimum et attributs oui / non ont leur pastille', ({ assert }) => {
    const chips = buildFilterChips(
      { ...EMPTY_CATALOGUE_FILTERS, priceFrom: 1.5, priceMax: 4, attributeFlagIds: [70, 71] },
      LABELS
    )

    assert.deepEqual(
      chips.map((chip) => [chip.kind, chip.param, chip.value, chip.label, chip.amount]),
      [
        ['priceFrom', 'priceFrom', null, null, 1.5],
        ['priceMax', 'priceMax', null, null, 4],
        ['attributeFlag', 'attributeFlagIds', '70', 'Passe au lave-vaisselle', null],
        // Attribut sans libellé (supprimé) : la pastille reste retirable.
        ['attributeFlag', 'attributeFlagIds', '71', null, null],
      ]
    )
  })

  test('withoutChip retire le prix minimum ou un oui / non, et lui seul', ({ assert }) => {
    const filters = {
      ...EMPTY_CATALOGUE_FILTERS,
      priceFrom: 1.5,
      priceMax: 4,
      attributeFlagIds: [70, 71],
    }
    const chips = buildFilterChips(filters, LABELS)

    const withoutFloor = withoutChip(filters, chipOf('priceFrom', chips))
    assert.isNull(withoutFloor.priceFrom)
    assert.equal(withoutFloor.priceMax, 4)
    assert.deepEqual(
      withoutChip(filters, chipOf('attributeFlag', chips, '70')).attributeFlagIds,
      [71]
    )
  })

  test('catalogueUrlWithoutChip retire le prix minimum et un oui / non de l’URL', ({ assert }) => {
    const url = '/fr/products?priceFrom=1.5&priceMax=4&attributeFlagIds[]=70&attributeFlagIds[]=71'
    const chips = buildFilterChips(
      { ...EMPTY_CATALOGUE_FILTERS, priceFrom: 1.5, priceMax: 4, attributeFlagIds: [70, 71] },
      LABELS
    )

    assert.equal(
      catalogueUrlWithoutChip(url, chipOf('priceFrom', chips)),
      '/fr/products?priceMax=4&attributeFlagIds%5B%5D=70&attributeFlagIds%5B%5D=71'
    )
    assert.equal(
      catalogueUrlWithoutChip(url, chipOf('attributeFlag', chips, '70')),
      '/fr/products?priceFrom=1.5&priceMax=4&attributeFlagIds=71'
    )
  })

  test('withoutChip retire le filtre désigné, et lui seul', ({ assert }) => {
    const chips = buildFilterChips(FILTERS, LABELS)

    assert.isNull(withoutChip(FILTERS, chipOf('priceMax', chips)).priceMax)
    assert.equal(withoutChip(FILTERS, chipOf('priceMax', chips)).moqMax, 50)
    assert.isNull(withoutChip(FILTERS, chipOf('moqMax', chips)).moqMax)
    assert.isNull(withoutChip(FILTERS, chipOf('leadTimeMax', chips)).leadTimeMax)
    assert.isFalse(withoutChip(FILTERS, chipOf('eco', chips)).ecoOnly)
    assert.deepEqual(withoutChip(FILTERS, chipOf('originZone', chips, 'france')).originZones, [
      'europe',
    ])
    assert.deepEqual(
      withoutChip(FILTERS, chipOf('attributeValue', chips, '10')).attributeValueIds,
      [11]
    )
    assert.deepEqual(
      withoutChip(FILTERS, chipOf('certification', chips, '30')).certificationIds,
      []
    )
    assert.deepEqual(withoutChip(FILTERS, chipOf('supplier', chips, '50')).supplierIds, [51])
    // L'original n'est pas muté.
    assert.equal(FILTERS.priceMax, 2)
  })

  test('withoutChip : la catégorie emporte les facettes d’attributs qui en dépendent', ({
    assert,
  }) => {
    const relaxed = withoutChip(
      { ...FILTERS, attributeRanges: [{ slug: 'capacity', minValue: 0, maxValue: 500 }] },
      chipOf('category', buildFilterChips(FILTERS, LABELS))
    )
    assert.isNull(relaxed.categoryId)
    assert.deepEqual(relaxed.attributeValueIds, [])
    assert.deepEqual(relaxed.attributeRanges, [])
    assert.deepEqual(relaxed.certificationIds, [30])
  })

  test('relaxationVariants : une variante par pastille, puis « sans aucun filtre »', ({
    assert,
  }) => {
    const filters = { ...EMPTY_CATALOGUE_FILTERS, search: 'mug', priceMax: 2, ecoOnly: true }
    const chips = buildFilterChips(filters, LABELS)

    const variants = relaxationVariants(filters, chips, 2)

    assert.deepEqual(
      variants.map((variant) => variant.chip?.kind ?? null),
      ['priceMax', 'eco', null]
    )
    assert.isNull(variants[0].filters.priceMax)
    assert.isTrue(variants[0].filters.ecoOnly)
    assert.deepEqual(variants[2].filters, { ...EMPTY_CATALOGUE_FILTERS, search: 'mug' })
  })

  test('relaxationVariants : un seul filtre à pastille, pas de variante « tous »', ({ assert }) => {
    const filters = { ...EMPTY_CATALOGUE_FILTERS, search: 'mug', priceMax: 2 }
    const variants = relaxationVariants(filters, buildFilterChips(filters, LABELS), 1)
    assert.deepEqual(
      variants.map((variant) => variant.chip?.kind ?? null),
      ['priceMax']
    )
  })

  test('relaxationVariants : un filtre sans pastille n’a que la variante « tous »', ({
    assert,
  }) => {
    const filters = { ...EMPTY_CATALOGUE_FILTERS, search: 'mug', newOnly: true }
    const variants = relaxationVariants(filters, [], 1)
    assert.lengthOf(variants, 1)
    assert.isNull(variants[0].chip)
    assert.isFalse(variants[0].filters.newOnly)
  })

  test('relaxationVariants : aucun filtre, aucune variante', ({ assert }) => {
    assert.deepEqual(relaxationVariants({ ...EMPTY_CATALOGUE_FILTERS, search: 'mug' }, [], 0), [])
  })

  test('relaxationVariants borne le nombre de filtres évalués', ({ assert }) => {
    const filters = {
      ...EMPTY_CATALOGUE_FILTERS,
      search: 'mug',
      certificationIds: Array.from({ length: 12 }, (_, index) => index + 1),
    }
    const variants = relaxationVariants(filters, buildFilterChips(filters, LABELS), 12)
    // 8 filtres au plus, puis « sans aucun filtre ».
    assert.lengthOf(variants, 9)
    assert.isNull(variants.at(-1)!.chip)
  })

  test('catalogueUrlWithoutChip retire le paramètre et repart de la première page', ({
    assert,
  }) => {
    const chips = buildFilterChips(FILTERS, LABELS)
    const url = '/fr/products?search=mug&priceMax=2&ecoOnly=true&sort=price_asc&page=3'

    assert.equal(
      catalogueUrlWithoutChip(url, chipOf('priceMax', chips)),
      '/fr/products?search=mug&ecoOnly=true&sort=price_asc'
    )
    assert.equal(
      catalogueUrlWithoutChip(url, chipOf('eco', chips)),
      '/fr/products?search=mug&priceMax=2&sort=price_asc'
    )
  })

  test('catalogueUrlWithoutChip ne retire qu’une valeur d’un paramètre répété', ({ assert }) => {
    const chips = buildFilterChips(FILTERS, LABELS)

    assert.equal(
      catalogueUrlWithoutChip(
        '/fr/products?originZones=france&originZones=europe',
        chipOf('originZone', chips, 'france')
      ),
      '/fr/products?originZones=europe'
    )
    assert.equal(
      catalogueUrlWithoutChip(
        '/fr/products?attributeValueIds=10&attributeValueIds=11&search=mug',
        chipOf('attributeValue', chips, '11')
      ),
      '/fr/products?search=mug&attributeValueIds=10'
    )
  })

  test('catalogueUrlWithoutChip : la catégorie emporte ses facettes', ({ assert }) => {
    assert.equal(
      catalogueUrlWithoutChip(
        '/fr/products?search=mug&categoryId=1&attributeValueIds=10&attributeRanges=capacity%3A0%3A500&certificationIds=30',
        chipOf('category', buildFilterChips(FILTERS, LABELS))
      ),
      '/fr/products?search=mug&certificationIds=30'
    )
  })

  test('catalogueUrlWithoutFilters ne garde que le terme et le tri', ({ assert }) => {
    assert.equal(
      catalogueUrlWithoutFilters(
        '/fr/products?search=mug&priceMax=2&categoryId=1&newOnly=true&sort=newest&page=2'
      ),
      '/fr/products?search=mug&sort=newest'
    )
    assert.equal(catalogueUrlWithoutFilters('/fr/products?priceMax=2'), '/fr/products')
  })

  test('baseParamName retire le suffixe de tableau, quelle que soit sa forme', ({ assert }) => {
    assert.equal(baseParamName('originZones'), 'originZones')
    assert.equal(baseParamName('originZones[]'), 'originZones')
    assert.equal(baseParamName('originZones[0]'), 'originZones')
    assert.equal(baseParamName('originZones[12]'), 'originZones')
  })

  test('catalogueUrlWithoutChip : liste écrite par une redirection du serveur (`x[0]=`)', ({
    assert,
  }) => {
    const chips = buildFilterChips(FILTERS, LABELS)
    const url =
      '/fr/products?search=crayon&originZones%5B0%5D=france&originZones%5B1%5D=europe&priceMax=2'

    assert.equal(
      catalogueUrlWithoutChip(url, chipOf('originZone', chips, 'france')),
      '/fr/products?search=crayon&priceMax=2&originZones=europe'
    )
    // Dernière valeur retirée : le paramètre disparaît.
    assert.equal(
      catalogueUrlWithoutChip(
        '/fr/products?search=crayon&certificationIds%5B0%5D=30',
        chipOf('certification', chips, '30')
      ),
      '/fr/products?search=crayon'
    )
  })

  test('catalogueUrlWithoutChip : liste écrite par une visite Inertia (`x[]=`)', ({ assert }) => {
    const chips = buildFilterChips(FILTERS, LABELS)

    assert.equal(
      catalogueUrlWithoutChip(
        '/fr/products?attributeValueIds%5B%5D=10&attributeValueIds%5B%5D=11&certificationIds%5B%5D=30',
        chipOf('attributeValue', chips, '10')
      ),
      '/fr/products?certificationIds%5B%5D=30&attributeValueIds=11'
    )
    assert.equal(
      catalogueUrlWithoutChip(
        '/fr/products?certificationIds%5B%5D=30&page=2',
        chipOf('certification', chips, '30')
      ),
      '/fr/products'
    )
  })

  test('catalogueUrlWithoutChip : la catégorie emporte ses facettes, sous toutes leurs formes', ({
    assert,
  }) => {
    assert.equal(
      catalogueUrlWithoutChip(
        '/fr/products?categoryId=1&attributeValueIds%5B0%5D=10&attributeRanges%5B%5D=capacity%3A0%3A500&originZones%5B0%5D=france',
        chipOf('category', buildFilterChips(FILTERS, LABELS))
      ),
      '/fr/products?originZones%5B0%5D=france'
    )
  })

  test('catalogueUrlWithoutFilters retire aussi les listes à crochets', ({ assert }) => {
    assert.equal(
      catalogueUrlWithoutFilters(
        '/fr/products?search=mug&originZones%5B0%5D=france&attributeValueIds%5B%5D=10&sort=newest'
      ),
      '/fr/products?search=mug&sort=newest'
    )
  })
})
