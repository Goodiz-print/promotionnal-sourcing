import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import ProductMarkingPosition from '#models/product_marking_position'
import ProductMarkingPriceTier from '#models/product_marking_price_tier'
import ProductMarkingService from '#services/product_marking_service'
import { MarkingTechniqueFactory } from '#database/factories/marking_technique_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { useDatabase } from '#tests/utils/setup'
import type Product from '#models/product'
import type {
  ProductMarkingPositionInput,
  ProductMarkingPriceTierInput,
} from '#shared/types/marking'

/** Synchronise le marquage dans une transaction, comme l'appelant réel. */
async function sync(
  product: Product,
  positions: ProductMarkingPositionInput[] | undefined,
  priceTiers?: ProductMarkingPriceTierInput[]
) {
  const service = await app.container.make(ProductMarkingService)
  await db.transaction((trx) => service.sync(trx, product, positions, priceTiers))
}

function positionsOf(product: Product) {
  return ProductMarkingPosition.query()
    .where('productId', product.id)
    .orderBy('position')
    .preload('techniques', (query) => query.orderBy('id'))
}

test.group('ProductMarkingService — sync', (group) => {
  useDatabase(group, { seed: 'none' })

  test('écrit positions et techniques, avec l’indicateur « par défaut » fourni', async ({
    assert,
  }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const [screen, embroidery] = await MarkingTechniqueFactory.createMany(2)
    await sync(product, [
      {
        name: 'Face',
        maxWidthMm: 200,
        maxHeightMm: 100,
        techniques: [
          { markingTechniqueId: screen.id, maxColors: 2, defaultSetupCharge: 35, isDefault: true },
          { markingTechniqueId: embroidery.id, isDefault: false },
        ],
      },
    ])

    const [position] = await positionsOf(product)
    assert.include(position.serialize(), { name: 'Face', maxWidthMm: 200, position: 0 })
    assert.deepEqual(
      position.techniques.map((row) => [row.markingTechniqueId, row.maxColors, row.isDefault]),
      [
        [screen.id, 2, true],
        [embroidery.id, null, false],
      ]
    )
    assert.equal(Number(position.techniques[0].defaultSetupCharge), 35)
  })

  test('saisie sans indicateur (formulaire) : jamais « par défaut »', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const technique = await MarkingTechniqueFactory.create()
    await sync(product, [{ name: 'Dos', techniques: [{ markingTechniqueId: technique.id }] }])

    const [position] = await positionsOf(product)
    assert.isFalse(position.techniques[0].isDefault)
  })

  test('remplace l’ensemble : un nouveau tableau réécrit positions et indicateurs', async ({
    assert,
  }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const technique = await MarkingTechniqueFactory.create()
    await sync(product, [
      { name: 'Face', techniques: [{ markingTechniqueId: technique.id, isDefault: true }] },
      { name: 'Dos', techniques: [] },
    ])
    await sync(product, [{ name: 'Manche', techniques: [{ markingTechniqueId: technique.id }] }])

    const positions = await positionsOf(product)
    assert.deepEqual(
      positions.map((position) => position.name),
      ['Manche']
    )
    assert.isFalse(positions[0].techniques[0].isDefault)
  })

  test('grille de prix réécrite ; positions undefined = inchangées', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const technique = await MarkingTechniqueFactory.create()
    await sync(product, [
      { name: 'Face', techniques: [{ markingTechniqueId: technique.id, isDefault: true }] },
    ])
    await sync(product, undefined, [
      { markingTechniqueId: technique.id, minQuantity: 100, unitPrice: 0.2 },
    ])

    const tiers = await ProductMarkingPriceTier.query().where('productId', product.id)
    assert.deepEqual(
      tiers.map((tier) => [tier.minQuantity, Number(tier.unitPrice), tier.currency]),
      [[100, 0.2, product.currency]]
    )
    const [position] = await positionsOf(product)
    assert.isTrue(position.techniques[0].isDefault)
  })

  test('technique inconnue ou en double sur une position : rejet, rien d’écrit', async ({
    assert,
  }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const technique = await MarkingTechniqueFactory.create()
    const twice = [{ markingTechniqueId: technique.id }, { markingTechniqueId: technique.id }]

    await assert.rejects(() => sync(product, [{ name: 'Face', techniques: twice }]))
    await assert.rejects(() =>
      sync(product, [{ name: 'Face', techniques: [{ markingTechniqueId: technique.id + 999 }] }])
    )
    assert.lengthOf(await positionsOf(product), 0)
  })

  test('palier de marquage en double : rejet', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const technique = await MarkingTechniqueFactory.create()
    const tier = { markingTechniqueId: technique.id, minQuantity: 100, unitPrice: 0.2 }

    await assert.rejects(() => sync(product, undefined, [tier, tier]))
    assert.lengthOf(await ProductMarkingPriceTier.query().where('productId', product.id), 0)
  })
})
