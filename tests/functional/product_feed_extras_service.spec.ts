import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import ProductFeedExtra from '#models/product_feed_extra'
import ProductFeedExtrasService from '#services/product_feed_extras_service'
import { ProductFactory } from '#database/factories/product_factory'
import { feedExtrasHash } from '#shared/helpers/feed_extras'
import { useDatabase } from '#tests/utils/setup'
import type Product from '#models/product'
import type { ProductFeedExtras } from '#shared/types/supplier_feed'

const EXTRAS: ProductFeedExtras = {
  product: { master_id: '49990001', themes: 'Noël' },
  variants: { 'FX-1': { variant_id: '1', stock: { next_arrival_qty: 5 } } },
  positions: { FRONT: { rotation: 90, points: [{ sequence_no: 1 }] } },
}

/** Écrit les extras dans une transaction, comme l'importeur. */
async function sync(product: Product, extras: ProductFeedExtras): Promise<boolean> {
  const service = await app.container.make(ProductFeedExtrasService)
  return db.transaction((trx) =>
    service.sync(trx, { productId: product.id, supplierId: product.supplierId, extras })
  )
}

function storedOf(product: Product) {
  return ProductFeedExtra.query().where('productId', product.id).firstOrFail()
}

test.group('ProductFeedExtrasService — sync', (group) => {
  useDatabase(group, { seed: 'none' })

  test('crée la ligne : contenu, fournisseur et empreinte', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()

    assert.isTrue(await sync(product, EXTRAS))

    const stored = await storedOf(product)
    assert.deepEqual(
      { product: stored.product, variants: stored.variants, positions: stored.positions },
      EXTRAS
    )
    assert.equal(stored.supplierId, product.supplierId)
    assert.equal(stored.contentHash, feedExtrasHash(EXTRAS))
  })

  test('contenu identique : aucune réécriture, updated_at inchangé', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, EXTRAS)
    const before = await storedOf(product)

    const reordered = {
      positions: EXTRAS.positions,
      variants: EXTRAS.variants,
      product: EXTRAS.product,
    }
    assert.isFalse(await sync(product, reordered))

    const after = await storedOf(product)
    assert.equal(after.updatedAt?.toMillis(), before.updatedAt?.toMillis())
  })

  test('une clé change : ligne réécrite, nouvelle empreinte, toujours une seule ligne', async ({
    assert,
  }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, EXTRAS)
    const changed = { ...EXTRAS, product: { ...EXTRAS.product, themes: 'Été' } }

    assert.isTrue(await sync(product, changed))

    const rows = await ProductFeedExtra.query().where('productId', product.id)
    assert.lengthOf(rows, 1)
    assert.deepEqual(rows[0].product, changed.product)
    assert.equal(rows[0].contentHash, feedExtrasHash(changed))
  })

  test('extras vides : objets vides écrits (jsonb), pas une erreur', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()

    await sync(product, { product: {}, variants: {}, positions: {} })

    const stored = await storedOf(product)
    assert.deepEqual([stored.product, stored.variants, stored.positions], [{}, {}, {}])
  })

  test('suppression de la fiche : extras supprimés en cascade', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, EXTRAS)

    await product.delete()

    const rows = await ProductFeedExtra.query().where('productId', product.id)
    assert.lengthOf(rows, 0)
  })

  test('erreur dans la transaction de la fiche : rien n’est écrit', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const service = await app.container.make(ProductFeedExtrasService)

    const write = db.transaction(async (trx) => {
      await service.sync(trx, {
        productId: product.id,
        supplierId: product.supplierId,
        extras: EXTRAS,
      })
      throw new Error('fiche invalide')
    })

    await assert.rejects(() => write, 'fiche invalide')
    assert.lengthOf(await ProductFeedExtra.query().where('productId', product.id), 0)
  })
})
