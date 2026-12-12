import { test } from '@japa/runner'
import { buildMidoceanIndex } from '#services/supplier_feed/midocean_feed_index'
import { normalizeMidoceanProduct } from '#services/supplier_feed/midocean_feed_mapper'
import {
  MIDOCEAN_PARTIAL_KEYS,
  MIDOCEAN_PERSISTED_KEYS,
  extrasByKey,
  midoceanExtras,
  midoceanImageAssets,
  midoceanPositionExtras,
  midoceanProductWithExtras,
  midoceanVariantExtras,
} from '#services/supplier_feed/midocean_feed_extras'
import { isEmptyFeedValue } from '#shared/helpers/feed_extras'
import { supplierFixture } from '#tests/utils/supplier_feed'
import type { FeedNode, ProductFeedExtras } from '#shared/types/supplier_feed'
import type {
  MidoceanCatalogueIndex,
  MidoceanExtrasLevel,
  MidoceanPrintDataFeed,
  MidoceanPrintProduct,
  MidoceanProduct,
  MidoceanStockFeed,
  MidoceanStockRow,
} from '#shared/types/supplier_feed_midocean'

const FEEDS = supplierFixture('midocean', 'feeds') as Record<string, unknown>
const PRODUCTS = FEEDS['/products/2.0'] as MidoceanProduct[]
const PRINT_DATA = FEEDS['/printdata/1.0'] as MidoceanPrintDataFeed
const STOCK = FEEDS['/stock/2.0'] as MidoceanStockFeed

const fixtureIndex = (): MidoceanCatalogueIndex =>
  buildMidoceanIndex({
    locale: 'fr',
    today: '2026-12-11',
    prices: FEEDS['/pricelist/2.0'],
    stock: STOCK,
    printData: PRINT_DATA,
    printPrices: FEEDS['/printpricelist/2.0'],
  })

const productOf = (code: string) => PRODUCTS.find((product) => product.master_code === code)!
const printOf = (code: string) =>
  (PRINT_DATA.products ?? []).find((print) => print.master_code === code)
const extrasOf = (code: string): ProductFeedExtras =>
  midoceanExtras(productOf(code), printOf(code), fixtureIndex().stockRows)

/**
 * Clés brutes non vides d'un nœud mal réparties : persistées mais archivées,
 * ou ni persistées ni archivées. Les clés partielles ont leurs propres tests.
 */
function partitionErrors(raw: object, extras: unknown, level: MidoceanExtrasLevel): string[] {
  const archived = (extras ?? {}) as FeedNode
  const persisted = new Set<string>(MIDOCEAN_PERSISTED_KEYS[level])
  const partial = new Set<string>(MIDOCEAN_PARTIAL_KEYS[level])
  return Object.entries(raw)
    .filter(([key, value]) => !isEmptyFeedValue(value) && !partial.has(key))
    .filter(([key]) => key in archived === persisted.has(key))
    .map(([key]) => `${level}.${key}`)
}

/** Erreurs de répartition de toute une fiche Midocean et de ses flux annexes. */
function productPartitionErrors(product: MidoceanProduct, index: MidoceanCatalogueIndex): string[] {
  const print = printOf(product.master_code!)
  const extras = midoceanExtras(product, print, index.stockRows)
  const variants = (product.variants ?? []).flatMap((variant) => {
    const archived = extras.variants[variant.sku!] ?? {}
    const stock = index.stockRows.get(variant.sku!) ?? {}
    return [
      ...partitionErrors(variant, archived, 'variant'),
      ...partitionErrors(stock, archived.stock, 'stock'),
    ]
  })
  const positions = (print?.printing_positions ?? []).flatMap((position) => {
    const archived = extras.positions[position.position_id!] ?? {}
    const techniques = (archived.printing_techniques ?? []) as FeedNode[]
    return [
      ...partitionErrors(position, archived, 'position'),
      ...(position.printing_techniques ?? []).flatMap((technique, rank) =>
        partitionErrors(technique, techniques[rank], 'technique')
      ),
    ]
  })
  return [
    ...partitionErrors(product, extras.product, 'product'),
    ...partitionErrors(print ?? {}, extras.product.printdata, 'printProduct'),
    ...variants,
    ...positions,
  ]
}

test.group('Midocean extras — listes de clés', () => {
  test('aucune clé n’est à la fois persistée et partielle', ({ assert }) => {
    const levels = Object.keys(MIDOCEAN_PERSISTED_KEYS) as MidoceanExtrasLevel[]
    const overlaps = levels.flatMap((level) =>
      MIDOCEAN_PARTIAL_KEYS[level].filter((key) =>
        (MIDOCEAN_PERSISTED_KEYS[level] as readonly string[]).includes(key)
      )
    )
    assert.deepEqual(overlaps, [])
  })

  test('exhaustivité : chaque clé de la fixture est persistée ou archivée, jamais les deux', ({
    assert,
  }) => {
    const index = fixtureIndex()
    const errors = PRODUCTS.flatMap((product) => productPartitionErrors(product, index))
    assert.deepEqual(errors, [])
  })

  test('aucun prix dans les extras de la fixture', ({ assert }) => {
    const json = JSON.stringify(PRODUCTS.map((product) => extrasOf(product.master_code!)))
    assert.notMatch(
      json,
      /"(price|scale|scales|setup|setup_repeat|var_costs|valid_until|currency)"/
    )
    assert.notInclude(json, '2,10')
  })
})

test.group('Midocean extras — fiche', () => {
  test('midoceanExtras : champs bruts sans colonne de la fiche et de son marquage', ({
    assert,
  }) => {
    assert.deepEqual(extrasOf('FX1001').product, {
      master_id: '49990001',
      type_of_products: 'textile',
      commodity_code: '6109 1000',
      number_of_print_positions: '2',
      product_name: 'FIXTEE',
      category_code: 'FIXTEX_TSH',
      product_class: 'T-shirt',
      volume: '0.9',
      volume_unit: 'cdm3',
      timestamp: '2026-11-26T17:15:52',
      short_description: 'T-shirt homme 150 g',
      long_description: 'T-shirt col rond en coton peigné.',
      material: 'Coton',
      printable: 'yes',
      sleeve: 'Court',
      neck: 'Col rond',
      details_textile: 'Coutures latérales, bande de propreté',
      printdata: {
        master_id: '49990001',
        item_color_numbers: ['WH', 'FM'],
        print_template: 'https://templates.fixture.example/FX1001-print-template.pdf',
      },
    })
  })

  test('midoceanExtras : thèmes et meilleure vente ; documents PDF exclus', ({ assert }) => {
    const { product } = extrasOf('FX2002')
    assert.include(Object.keys(product), 'themes')
    assert.equal(product.top_seller, 'yes')
    assert.notProperty(product, 'digital_assets')
    assert.deepEqual(product.printdata, {
      master_id: '49990002',
      item_color_numbers: ['03', '99'],
      print_manipulation: 'B',
      print_template: 'https://templates.fixture.example/FX2002-print-template.pdf',
    })
  })

  test('midoceanExtras : sans marquage ni stock, ni printdata ni positions', ({ assert }) => {
    const extras = midoceanExtras(
      { master_code: 'X', master_id: '7', variants: [] },
      undefined,
      new Map()
    )
    assert.deepEqual(extras, { product: { master_id: '7' }, variants: {}, positions: {} })
  })
})

test.group('Midocean extras — déclinaisons', () => {
  test('midoceanVariantExtras : champs bruts, images complètes, deux arrivées de stock', ({
    assert,
  }) => {
    const variant = productOf('FX1001').variants![1]
    const stock = fixtureIndex().stockRows.get('FX1001-WH-M')
    assert.deepEqual(midoceanVariantExtras(variant, stock), {
      variant_id: '19990002',
      release_date: '2020-09-15',
      product_proposition_category: '901',
      category_level1: 'Vêtements et habillement',
      category_level2: 'T-shirts',
      category_level3: 'Manches courtes',
      color_group: 'Blanc',
      plc_status: '16',
      plc_status_description: 'COLLECTION',
      size_textile: 'M',
      digital_assets: [
        {
          subtype: 'item_picture_front',
          url: 'https://cdn.fixture.example/image/700X700/fx1001-wh.jpg',
          url_highress: 'https://cdn.fixture.example/image/original/fx1001-wh.jpg',
        },
      ],
      stock: {
        first_arrival_date: '2020-01-15',
        first_arrival_qty: 300,
        next_arrival_date: '2099-02-01',
        next_arrival_qty: 5000,
      },
    })
  })

  test('midoceanVariantExtras : pms_color archivé seulement quand il vaut SKIP', ({ assert }) => {
    const [black, multi] = productOf('FX2002').variants!
    assert.notProperty(midoceanVariantExtras(black, undefined), 'pms_color')
    assert.equal(midoceanVariantExtras(multi, undefined).pms_color, 'SKIP')
    assert.notProperty(midoceanVariantExtras({ sku: 'A', pms_color: null }, undefined), 'pms_color')
  })

  test('midoceanVariantExtras : date d’arrêt de série', ({ assert }) => {
    const extras = extrasOf('FX3003').variants['FX3003-06']
    assert.equal(extras.discontinued_date, '2026-06-30')
  })

  test('midoceanImageAssets : images seules, documents écartés', ({ assert }) => {
    const assets = [
      { type: 'image', subtype: 'item_picture_side', url: 'https://a/1.jpg', url_highress: null },
      { type: 'document', subtype: 'manual', url: 'https://a/manual.pdf' },
    ]
    assert.deepEqual(midoceanImageAssets(assets), [
      { subtype: 'item_picture_side', url: 'https://a/1.jpg' },
    ])
    assert.deepEqual(midoceanImageAssets(null), [])
  })

  test('midoceanExtras : ligne de stock sans réassort, aucune sous-clé stock', ({ assert }) => {
    assert.notProperty(extrasOf('FX1001').variants['FX1001-WH-S'], 'stock')
  })
})

test.group('Midocean extras — positions', () => {
  test('midoceanPositionExtras : géométrie, images de toutes les couleurs, code des techniques', ({
    assert,
  }) => {
    const position = printOf('FX1001')!.printing_positions![0]
    assert.deepEqual(midoceanPositionExtras(position), {
      rotation: 0,
      print_position_type: 'Rectangle',
      category: 'Regular',
      points: [
        { distance_from_left: 372, distance_from_top: 586, sequence_no: 1 },
        { distance_from_left: 557, distance_from_top: 894, sequence_no: 2 },
      ],
      images: [
        { variant_color: 'FM' },
        {
          print_position_image_blank:
            'https://positions.fixture.example/FX1001-WH_POS1-no-area.jpg',
          print_position_image_with_area: 'https://positions.fixture.example/FX1001-WH_POS1.jpg',
          variant_color: 'WH',
        },
      ],
      printing_techniques: [{ id: 'ST1' }, { id: 'TD1' }],
    })
  })

  test('midoceanExtras : positions par position_id, distance du miroir', ({ assert }) => {
    const { positions } = extrasOf('FX2002')
    assert.sameMembers(Object.keys(positions), ['SIDE 1', 'ROUNDSCREEN'])
    assert.equal(positions['SIDE 1'].distance_of_mirror_position, 75)
  })

  test('extrasByKey : clé absente remplacée par son rang, extras vides écartés', ({ assert }) => {
    const nodes = [
      { id: 'A', v: 1 },
      { id: null, v: 2 },
      { id: 'C', v: null },
    ]
    const byKey = extrasByKey(
      nodes,
      (node) => node.id,
      (node) => ({ v: node.v })
    )
    assert.deepEqual(byKey, { 'A': { v: 1 }, '#1': { v: 2 } })
  })
})

test.group('Midocean extras — fiche normalisée', () => {
  test('midoceanProductWithExtras : fiche du mapper accompagnée de ses extras', ({ assert }) => {
    const index = fixtureIndex()
    const product = midoceanProductWithExtras(productOf('FX1001'), index)
    const { feedExtras, ...normalized } = product
    assert.deepEqual(normalized, normalizeMidoceanProduct(productOf('FX1001'), index))
    assert.deepEqual(feedExtras, extrasOf('FX1001'))
  })

  test('midoceanExtras : stock d’un SKU inconnu de la fiche ignoré', ({ assert }) => {
    const stock = new Map<string, MidoceanStockRow>([['FX9999-00', { sku: 'FX9999-00', qty: 1 }]])
    const print: MidoceanPrintProduct | undefined = undefined
    assert.deepEqual(midoceanExtras(productOf('FX3003'), print, stock).variants, {
      'FX3003-06': extrasOf('FX3003').variants['FX3003-06'],
    })
  })
})
