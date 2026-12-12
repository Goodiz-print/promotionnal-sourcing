import { test } from '@japa/runner'
import {
  childFeedPath,
  feedFieldNames,
  feedKeyStats,
  feedPathStep,
  feedRecordValue,
  feedValueKind,
  feedValueLabel,
  feedValueStats,
  feedValuesAt,
  formatFeedKeyStat,
  formatFeedKeyStats,
  formatFeedValueStats,
  isFeedRecord,
  knownFeedNodes,
  splitFeedPath,
  unknownFeedKeys,
} from '#shared/helpers/feed_keys'
import {
  MIDOCEAN_FEED_SCHEMAS,
  MIDOCEAN_VALUE_CHECKS,
  hasDivergentCategory,
  midoceanCategoryDivergences,
} from '#services/supplier_feed/midocean_feed_keys'
import { supplierFixture } from '#tests/utils/supplier_feed'
import type { FeedKeySchema } from '#shared/types/supplier_feed'

const FEEDS = supplierFixture('midocean', 'feeds') as Record<string, unknown>

/** Flux miniature : liste de fiches, déclinaisons imbriquées. */
const SAMPLE = [
  { code: 'A', theme: 'Noël', variants: [{ sku: 'A-1', price: '1,10' }, { sku: 'A-2' }] },
  { code: 'B', theme: null, extra: { nested: 1 }, variants: [] },
]

const SAMPLE_SCHEMA: FeedKeySchema = {
  fields: ['code', 'theme', 'variants'],
  children: { variants: { fields: ['sku', 'price'] } },
}

test.group('Clés de flux — parcours', () => {
  test('feedFieldNames : clés d’un ensemble exhaustif, dans l’ordre', ({ assert }) => {
    assert.deepEqual(feedFieldNames<{ a?: string; b: number }>({ a: true, b: true }), ['a', 'b'])
  })

  test('feedValueKind et isFeedRecord : nature d’une valeur JSON', ({ assert }) => {
    assert.deepEqual(['x', 1, true, null, undefined, [], {}].map(feedValueKind), [
      'string',
      'number',
      'boolean',
      'null',
      'null',
      'array',
      'object',
    ])
    assert.isTrue(isFeedRecord({}))
    assert.isFalse(isFeedRecord([]))
    assert.isFalse(isFeedRecord(null))
  })

  test('childFeedPath et splitFeedPath : chemins de clés', ({ assert }) => {
    assert.equal(childFeedPath('', 'currency'), 'currency')
    assert.equal(childFeedPath('[]', 'sku'), '[].sku')
    assert.deepEqual(splitFeedPath('[].variants[].sku'), { parent: '[].variants[]', key: 'sku' })
    assert.deepEqual(splitFeedPath('currency'), { parent: '', key: 'currency' })
  })

  test('feedKeyStats : fréquence et natures de chaque clé, jamais les valeurs', ({ assert }) => {
    assert.deepEqual(feedKeyStats(SAMPLE), [
      { path: '[].code', count: 2, kinds: ['string'] },
      { path: '[].extra', count: 1, kinds: ['object'] },
      { path: '[].extra.nested', count: 1, kinds: ['number'] },
      { path: '[].theme', count: 2, kinds: ['null', 'string'] },
      { path: '[].variants', count: 2, kinds: ['array'] },
      { path: '[].variants[].price', count: 1, kinds: ['string'] },
      { path: '[].variants[].sku', count: 2, kinds: ['string'] },
    ])
    assert.deepEqual(feedKeyStats(null), [])
  })

  test('knownFeedNodes : champs connus par chemin de nœud', ({ assert }) => {
    const nodes = knownFeedNodes(SAMPLE_SCHEMA, '[]')
    assert.deepEqual([...nodes.keys()], ['[]', '[].variants[]'])
    assert.isTrue(nodes.get('[].variants[]')?.has('sku'))
  })

  test('unknownFeedKeys : clés hors de nos types, sans détailler leur contenu', ({ assert }) => {
    assert.deepEqual(unknownFeedKeys(feedKeyStats(SAMPLE), SAMPLE_SCHEMA, '[]'), ['[].extra'])
    const withoutPrice = { ...SAMPLE_SCHEMA, children: { variants: { fields: ['sku'] } } }
    assert.deepEqual(unknownFeedKeys(feedKeyStats(SAMPLE), withoutPrice, '[]'), [
      '[].extra',
      '[].variants[].price',
    ])
  })

  test('feedPathStep et feedRecordValue : un segment de chemin', ({ assert }) => {
    assert.deepEqual(feedPathStep(SAMPLE, '[]'), SAMPLE)
    assert.deepEqual(feedPathStep(SAMPLE[0], 'theme'), ['Noël'])
    assert.deepEqual(feedPathStep(SAMPLE[0], 'variants[]'), SAMPLE[0].variants)
    assert.deepEqual(feedPathStep(SAMPLE[0], 'absent'), [])
    assert.deepEqual(feedPathStep(SAMPLE[0], 'theme[]'), [])
    assert.equal(feedRecordValue({ a: 1 }, 'a'), 1)
    assert.isUndefined(feedRecordValue([], 'a'))
  })

  test('feedValuesAt : valeurs d’un chemin, listes aplaties', ({ assert }) => {
    assert.deepEqual(feedValuesAt(SAMPLE, '[].theme'), ['Noël', null])
    assert.deepEqual(feedValuesAt(SAMPLE, '[].variants[].sku'), ['A-1', 'A-2'])
    assert.deepEqual(feedValuesAt({ currency: 'EUR' }, 'currency'), ['EUR'])
    assert.deepEqual(feedValuesAt(null, '[].theme'), [])
  })

  test('feedValueLabel et feedValueStats : valeurs distinctes, plus fréquentes d’abord', ({
    assert,
  }) => {
    assert.equal(feedValueLabel('Noël'), 'Noël')
    assert.equal(feedValueLabel(['a']), '["a"]')
    assert.equal(feedValueLabel(undefined), 'null')
    assert.deepEqual(feedValueStats(['b', 'a', 'b', null]), [
      { value: 'b', count: 2 },
      { value: 'a', count: 1 },
      { value: 'null', count: 1 },
    ])
  })

  test('formatFeedKeyStat(s) et formatFeedValueStats : lignes de la commande', ({ assert }) => {
    const stat = { path: '[].code', count: 2, kinds: ['null', 'string'] as const }
    assert.equal(
      formatFeedKeyStat({ ...stat, kinds: [...stat.kinds] }, 10),
      '[].code            2  null|string'
    )
    assert.deepEqual(
      formatFeedKeyStats([
        { path: 'a', count: 1, kinds: ['string'] },
        { path: 'abc', count: 12, kinds: ['number'] },
      ]),
      ['a           1  string', 'abc        12  number']
    )
    const values = [
      { value: 'x', count: 3 },
      { value: 'y', count: 1 },
      { value: 'z', count: 1 },
    ]
    assert.equal(formatFeedValueStats(values, 2), 'x (3), y (1), … (+1)')
    assert.equal(formatFeedValueStats(values, 5), 'x (3), y (1), z (1)')
    assert.equal(formatFeedValueStats([], 5), '(aucune)')
  })
})

test.group('Clés de flux — Midocean', () => {
  test('la fixture ne porte aucune clé absente de nos types', ({ assert }) => {
    const checks = [
      ['products', '/products/2.0', '[]'],
      ['prices', '/pricelist/2.0', ''],
      ['stock', '/stock/2.0', ''],
      ['printData', '/printdata/1.0', ''],
      ['printPrices', '/printpricelist/2.0', ''],
    ] as const
    checks.forEach(([name, path, root]) =>
      assert.deepEqual(
        unknownFeedKeys(feedKeyStats(FEEDS[path]), MIDOCEAN_FEED_SCHEMAS[name], root),
        []
      )
    )
  })

  test('une clé nouvelle du flux est signalée', ({ assert }) => {
    const prices = { currency: 'EUR', price: [{ sku: 'A', price: '1', promo: true }] }
    assert.deepEqual(unknownFeedKeys(feedKeyStats(prices), MIDOCEAN_FEED_SCHEMAS.prices, ''), [
      'price[].promo',
    ])
  })

  test('les champs contrôlés ne sont jamais des champs de prix', ({ assert }) => {
    const paths = Object.values(MIDOCEAN_VALUE_CHECKS).flat()
    assert.isTrue(paths.includes('price[].valid_until'))
    assert.isFalse(paths.some((path) => /price$|setup|next_price|scale/.test(path)))
  })

  test('valid_until : valeurs distinctes par SKU de la fixture', ({ assert }) => {
    assert.deepEqual(feedValueStats(feedValuesAt(FEEDS['/pricelist/2.0'], 'price[].valid_until')), [
      { value: '2098-01-31', count: 2 },
      { value: '2026-06-30', count: 1 },
      { value: '2098-03-31', count: 1 },
      { value: '9999-12-31', count: 1 },
    ])
  })

  test('hasDivergentCategory et midoceanCategoryDivergences : déclinaisons divergentes', ({
    assert,
  }) => {
    const divergent = {
      variants: [
        { category_level1: 'Maison', category_level2: 'Cuisine' },
        { category_level1: 'Maison', category_level2: 'Table' },
      ],
    }
    assert.isFalse(hasDivergentCategory(divergent, 'category_level1'))
    assert.isTrue(hasDivergentCategory(divergent, 'category_level2'))
    assert.deepEqual(midoceanCategoryDivergences([divergent, { variants: [] }]), {
      category_level1: 0,
      category_level2: 1,
      category_level3: 0,
    })
    assert.deepEqual(midoceanCategoryDivergences(FEEDS['/products/2.0'] as unknown[]), {
      category_level1: 0,
      category_level2: 0,
      category_level3: 0,
    })
  })
})
