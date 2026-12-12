import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import SupplierFeedSnapshotService from '#services/supplier_feed/supplier_feed_snapshot_service'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { useDatabase } from '#tests/utils/setup'
import type { SupplierFeedSnapshotInput } from '#shared/types/supplier_feed'

/** État de flux minimal (valeurs fictives), surchargé au besoin. */
function snapshot(overrides: Partial<SupplierFeedSnapshotInput> = {}): SupplierFeedSnapshotInput {
  return {
    feed: 'printpricelist/2.0',
    sourceDate: null,
    validFrom: '2026-12-11',
    validUntil: '2027-06-30',
    currency: 'EUR',
    recordCount: 2,
    payload: { print_techniques: [{ id: 'T1', pricing_type: 'NumberOfColours' }] },
    ...overrides,
  }
}

test.group('SupplierFeedSnapshotService', (group) => {
  useDatabase(group, { seed: 'none' })

  test('record crée une ligne par flux, avec dates, volume et données brutes', async ({
    assert,
  }) => {
    const supplier = await SupplierFactory.create()
    const service = await app.container.make(SupplierFeedSnapshotService)
    await service.record(supplier.id, [
      snapshot(),
      snapshot({
        feed: 'stock/2.0',
        sourceDate: '2026-12-10',
        validFrom: null,
        validUntil: null,
        currency: null,
        recordCount: 7,
        payload: null,
      }),
    ])

    const [printPrices, stock] = await service.forSupplier(supplier.id)
    assert.equal(printPrices.feed, 'printpricelist/2.0')
    assert.equal(printPrices.validFrom?.toISODate(), '2026-12-11')
    assert.equal(printPrices.validUntil?.toISODate(), '2027-06-30')
    assert.include(printPrices.serialize(), { currency: 'EUR', recordCount: 2 })
    assert.deepEqual(printPrices.payload, {
      print_techniques: [{ id: 'T1', pricing_type: 'NumberOfColours' }],
    })
    assert.isNotNull(printPrices.fetchedAt)
    assert.equal(stock.sourceDate?.toISODate(), '2026-12-10')
    assert.isNull(stock.payload)
  })

  test('record remplace l’état d’un flux, garde celui des flux non relus', async ({ assert }) => {
    const supplier = await SupplierFactory.create()
    const service = await app.container.make(SupplierFeedSnapshotService)
    await service.record(supplier.id, [snapshot(), snapshot({ feed: 'stock/2.0' })])
    const [before] = await service.forSupplier(supplier.id)

    await service.record(supplier.id, [
      snapshot({ validUntil: null, recordCount: 3, payload: null }),
    ])

    const snapshots = await service.forSupplier(supplier.id)
    assert.deepEqual(
      snapshots.map((row) => row.feed),
      ['printpricelist/2.0', 'stock/2.0']
    )
    const [after] = snapshots
    assert.equal(after.id, before.id)
    assert.isNull(after.validUntil)
    assert.equal(after.recordCount, 3)
    assert.isNull(after.payload)
    assert.isTrue(after.fetchedAt >= before.fetchedAt)
  })

  test('forSupplier : seulement les flux du fournisseur demandé ; record vide sans effet', async ({
    assert,
  }) => {
    const [mine, other] = await SupplierFactory.createMany(2)
    const service = await app.container.make(SupplierFeedSnapshotService)
    await service.record(other.id, [snapshot()])
    await service.record(mine.id, [])

    assert.lengthOf(await service.forSupplier(mine.id), 0)
    assert.lengthOf(await service.forSupplier(other.id), 1)
  })
})
