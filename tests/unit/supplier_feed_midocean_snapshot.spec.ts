import { test } from '@japa/runner'
import {
  midoceanFeedSnapshots,
  midoceanPricesSnapshot,
  midoceanPrintDataSnapshot,
  midoceanPrintPricesSnapshot,
  midoceanProductsSnapshot,
  midoceanStockSnapshot,
} from '#services/supplier_feed/midocean_feed_snapshot'
import { supplierFixture } from '#tests/utils/supplier_feed'
import type { MidoceanPrintPriceFeed } from '#shared/types/supplier_feed_midocean'

const FEEDS = supplierFixture('midocean', 'feeds') as Record<string, unknown>

test.group('Midocean — état global des flux', () => {
  test('products : nombre de fiches, sans date ni données globales', ({ assert }) => {
    assert.deepEqual(midoceanProductsSnapshot(FEEDS['/products/2.0'] as unknown[]), {
      feed: 'products/2.0',
      sourceDate: null,
      validFrom: null,
      validUntil: null,
      currency: null,
      recordCount: 4,
      payload: null,
    })
  })

  test('pricelist : date, devise, SKU et validité la plus proche, sans prix', ({ assert }) => {
    assert.deepEqual(midoceanPricesSnapshot(FEEDS['/pricelist/2.0']), {
      feed: 'pricelist/2.0',
      sourceDate: '2026-12-11',
      validFrom: null,
      // « 2026-06-30 » la plus proche ; absente et « 9999-12-31 » ignorées.
      validUntil: '2026-06-30',
      currency: 'EUR',
      recordCount: 6,
      payload: null,
    })
  })

  test('stock : date de mise à jour et nombre de SKU', ({ assert }) => {
    const snapshot = midoceanStockSnapshot(FEEDS['/stock/2.0'])
    assert.include(snapshot, { feed: 'stock/2.0', recordCount: 7, payload: null })
    assert.match(snapshot.sourceDate ?? '', /^\d{4}-\d{2}-\d{2}$/)
  })

  test('printdata : libellés multilingues des techniques gardés bruts', ({ assert }) => {
    const feed = FEEDS['/printdata/1.0'] as { printing_technique_descriptions: unknown[] }
    const snapshot = midoceanPrintDataSnapshot(feed)
    assert.include(snapshot, { feed: 'printdata/1.0', recordCount: 3 })
    assert.deepEqual(snapshot.payload, {
      printing_technique_descriptions: feed.printing_technique_descriptions,
    })
  })

  test('printpricelist : période, devise et grille complète gardée brute', ({ assert }) => {
    const feed = FEEDS['/printpricelist/2.0'] as MidoceanPrintPriceFeed
    const snapshot = midoceanPrintPricesSnapshot(feed)
    assert.include(snapshot, {
      feed: 'printpricelist/2.0',
      validFrom: '2026-12-11',
      // « 9999-12-31 » : sans échéance.
      validUntil: null,
      currency: 'EUR',
      recordCount: 5,
    })
    // Rien n'est perdu : description des manutentions, pricing_type, next_price…
    assert.deepEqual(snapshot.payload, {
      print_manipulations: feed.print_manipulations,
      print_techniques: feed.print_techniques,
    })
  })

  test('printpricelist : échéance datée conservée', ({ assert }) => {
    const snapshot = midoceanPrintPricesSnapshot({
      pricelist_valid_from: '2027-01-01',
      pricelist_valid_until: '2027-06-30',
    })
    assert.include(snapshot, { validFrom: '2027-01-01', validUntil: '2027-06-30', recordCount: 0 })
  })

  test('midoceanFeedSnapshots : un état par flux lu, flux indisponible ignoré', ({ assert }) => {
    const all = midoceanFeedSnapshots({
      products: FEEDS['/products/2.0'] as unknown[],
      prices: FEEDS['/pricelist/2.0'],
      stock: FEEDS['/stock/2.0'],
      printData: FEEDS['/printdata/1.0'],
      printPrices: FEEDS['/printpricelist/2.0'],
    })
    assert.deepEqual(
      all.map((snapshot) => snapshot.feed),
      ['products/2.0', 'pricelist/2.0', 'stock/2.0', 'printdata/1.0', 'printpricelist/2.0']
    )
    const partial = midoceanFeedSnapshots({
      products: [],
      prices: null,
      stock: FEEDS['/stock/2.0'],
      printData: null,
      printPrices: null,
    })
    assert.deepEqual(
      partial.map((snapshot) => [snapshot.feed, snapshot.recordCount]),
      [
        ['products/2.0', 0],
        ['stock/2.0', 7],
      ]
    )
  })
})
