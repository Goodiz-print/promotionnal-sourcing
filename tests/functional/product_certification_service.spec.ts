import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import ProductCertificationService from '#services/product_certification_service'
import { CategoryFactory } from '#database/factories/category_factory'
import { CertificationFactory } from '#database/factories/certification_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { useDatabase } from '#tests/utils/setup'
import type Product from '#models/product'

async function product(): Promise<Product> {
  const supplier = await SupplierFactory.create()
  const category = await CategoryFactory.create()
  return ProductFactory.merge({ supplierId: supplier.id, categoryId: category.id }).create()
}

/** Lignes du pivot d'un produit : id du label → origine. */
async function links(productId: number): Promise<Record<number, string>> {
  const rows: { certification_id: number; source: string }[] = await db
    .from('product_certifications')
    .where('product_id', productId)
    .select('certification_id', 'source')
  return Object.fromEntries(rows.map((row) => [row.certification_id, row.source]))
}

test.group('ProductCertificationService', (group) => {
  useDatabase(group)

  test('syncFromFeed : rattache en `feed`, retire les lignes du flux disparues', async ({
    assert,
  }) => {
    const service = await app.container.make(ProductCertificationService)
    const sheet = await product()
    const [kept, dropped, added] = await CertificationFactory.createMany(3)

    await db.transaction((trx) => service.syncFromFeed(trx, sheet, [kept.id, dropped.id]))
    await db.transaction((trx) => service.syncFromFeed(trx, sheet, [kept.id, added.id]))

    assert.deepEqual(await links(sheet.id), { [kept.id]: 'feed', [added.id]: 'feed' })
  })

  test('syncFromFeed : une saisie manuelle n’est jamais retirée ni requalifiée', async ({
    assert,
  }) => {
    const service = await app.container.make(ProductCertificationService)
    const sheet = await product()
    const [typed, alsoInFeed] = await CertificationFactory.createMany(2)
    await sheet.related('certifications').attach([typed.id, alsoInFeed.id])

    await db.transaction((trx) => service.syncFromFeed(trx, sheet, [alsoInFeed.id]))
    await db.transaction((trx) => service.syncFromFeed(trx, sheet, []))

    assert.deepEqual(await links(sheet.id), { [typed.id]: 'manual', [alsoInFeed.id]: 'manual' })
  })

  test('hasEcoCertification : vrai dès qu’un label éco est rattaché, quelle qu’en soit l’origine', async ({
    assert,
  }) => {
    const service = await app.container.make(ProductCertificationService)
    const sheet = await product()
    const plain = await CertificationFactory.merge({ isEco: false }).create()
    const eco = await CertificationFactory.merge({ isEco: true }).create()

    await db.transaction(async (trx) => {
      await service.syncFromFeed(trx, sheet, [plain.id])
      assert.isFalse(await service.hasEcoCertification(trx, sheet))
      await service.syncFromFeed(trx, sheet, [plain.id, eco.id])
      assert.isTrue(await service.hasEcoCertification(trx, sheet))
    })
  })
})
