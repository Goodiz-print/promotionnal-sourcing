import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import ProductMarkingPosition from '#models/product_marking_position'
import ProductMarkingPriceTier from '#models/product_marking_price_tier'
import ProductMarkingService from '#services/product_marking_service'
import StorageObject from '#models/storage_object'
import { MarkingTechniqueFactory } from '#database/factories/marking_technique_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { StorageObjectFactory } from '#database/factories/storage_object_factory'
import { useDatabase } from '#tests/utils/setup'
import { useFakeStorage } from '#tests/utils/storage'
import type Product from '#models/product'
import type {
  ProductMarkingPositionInput,
  ProductMarkingPriceTierInput,
} from '#shared/types/marking'

/**
 * Synchronise le marquage dans une transaction, comme l'appelant réel ; renvoie
 * les pierres tombales des photos de zone.
 */
async function sync(
  product: Product,
  positions: ProductMarkingPositionInput[] | undefined,
  priceTiers?: ProductMarkingPriceTierInput[]
): Promise<number[]> {
  const service = await app.container.make(ProductMarkingService)
  return db.transaction((trx) => service.sync(trx, product, positions, priceTiers))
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

  test('saisie sans indicateur sur une position nouvelle : aucune technique par défaut', async ({
    assert,
  }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const technique = await MarkingTechniqueFactory.create()
    await sync(product, [{ name: 'Dos', techniques: [{ markingTechniqueId: technique.id }] }])

    const [position] = await positionsOf(product)
    assert.isFalse(position.techniques[0].isDefault)
  })

  test('saisie sans indicateur (formulaire) : la technique par défaut connue est conservée', async ({
    assert,
  }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const [screen, embroidery, laser] = await MarkingTechniqueFactory.createMany(3)
    await sync(product, [
      {
        name: 'Face',
        techniques: [
          { markingTechniqueId: screen.id, isDefault: false },
          { markingTechniqueId: embroidery.id, isDefault: true },
        ],
      },
      { name: 'Dos', techniques: [{ markingTechniqueId: screen.id, isDefault: true }] },
    ])
    // Le formulaire renvoie les positions sans `isDefault` ; « Dos » perd sa technique.
    await sync(product, [
      {
        name: 'Face',
        techniques: [
          { markingTechniqueId: laser.id },
          { markingTechniqueId: embroidery.id, maxColors: 4 },
        ],
      },
      { name: 'Dos', techniques: [{ markingTechniqueId: laser.id }] },
    ])

    const [face, back] = await positionsOf(product)
    assert.sameDeepMembers(
      face.techniques.map((row) => [row.markingTechniqueId, row.maxColors, row.isDefault]),
      [
        [laser.id, null, false],
        [embroidery.id, 4, true],
      ]
    )
    // L'ancienne technique par défaut n'est plus proposée : plus de défaut.
    assert.isFalse(back.techniques.some((row) => row.isDefault))
  })

  test('indicateur fourni : il fait foi, y compris pour retirer le défaut', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const [screen, embroidery] = await MarkingTechniqueFactory.createMany(2)
    const face = (screenDefault: boolean, embroideryDefault?: boolean) => [
      {
        name: 'Face',
        techniques: [
          { markingTechniqueId: screen.id, isDefault: screenDefault },
          { markingTechniqueId: embroidery.id, isDefault: embroideryDefault },
        ],
      },
    ]
    const defaults = async () => {
      const [position] = await positionsOf(product)
      return position.techniques.filter((row) => row.isDefault).map((row) => row.markingTechniqueId)
    }

    await sync(product, face(true, false))
    await sync(product, face(false, true))
    assert.deepEqual(await defaults(), [embroidery.id])
    // Une seule valeur explicite suffit : les techniques sans indicateur valent `false`.
    await sync(product, face(false))
    assert.deepEqual(await defaults(), [])
  })

  test('deux techniques par défaut sur une position : rejet, rien d’écrit', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const [screen, embroidery] = await MarkingTechniqueFactory.createMany(2)
    const techniques = [
      { markingTechniqueId: screen.id, isDefault: true },
      { markingTechniqueId: embroidery.id, isDefault: true },
    ]

    await assert.rejects(() => sync(product, [{ name: 'Face', techniques }]))
    assert.lengthOf(await positionsOf(product), 0)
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
    // Position renommée : le défaut de « Face » ne suit pas.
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

test.group('ProductMarkingService — photos des zones (lot 4c)', (group) => {
  useDatabase(group, { seed: 'none' })
  useFakeStorage(group)

  const FACE_URL = 'https://assets.fixture.example/zones/face.jpg'

  /** Statut actuel de la clé d'un objet (`release` la remplace par une pierre tombale). */
  async function statusOf(object: StorageObject) {
    const rows = await StorageObject.query().where('key', object.key)
    return rows.map((row) => row.status)
  }

  test('photo écrite par l’import, gardée par une saisie sans photo (formulaire)', async ({
    assert,
  }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const photo = await StorageObjectFactory.create()
    await sync(product, [
      { name: 'Face', imageStorageObjectId: photo.id, imageSourceUrl: FACE_URL },
    ])

    const tombstones = await sync(product, [{ name: 'Face', maxWidthMm: 80 }])

    const [position] = await positionsOf(product)
    assert.include(position.serialize(), {
      maxWidthMm: 80,
      imageStorageObjectId: photo.id,
      imageSourceUrl: FACE_URL,
    })
    assert.deepEqual(tombstones, [])
    assert.deepEqual(await statusOf(photo), ['ready'])
  })

  test('photo remplacée, retirée ou zone renommée : l’ancienne devient une pierre tombale', async ({
    assert,
  }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    const [face, back, next] = await StorageObjectFactory.createMany(3)
    await sync(product, [
      { name: 'Face', imageStorageObjectId: face.id, imageSourceUrl: FACE_URL },
      { name: 'Dos', imageStorageObjectId: back.id, imageSourceUrl: null },
    ])

    // Face : nouvelle photo ; Dos renommé « Manche » : sa photo n'est plus reprise.
    const tombstones = await sync(product, [
      { name: 'Face', imageStorageObjectId: next.id, imageSourceUrl: FACE_URL },
      { name: 'Manche' },
    ])

    const purged = await StorageObject.query().whereIn('id', tombstones)
    assert.sameMembers(
      purged.map((row) => row.key),
      [face.key, back.key]
    )
    assert.deepEqual(await statusOf(face), ['pending_delete'])
    assert.deepEqual(await statusOf(back), ['pending_delete'])
    assert.deepEqual(await statusOf(next), ['ready'])
    const positions = await positionsOf(product)
    assert.deepEqual(
      positions.map((position) => [position.name, position.imageStorageObjectId]),
      [
        ['Face', next.id],
        ['Manche', null],
      ]
    )
  })

  test('photo partagée avec la zone d’une autre fiche : jamais libérée', async ({ assert }) => {
    const [first, second] = await ProductFactory.with('supplier').with('category').createMany(2)
    const photo = await StorageObjectFactory.create()
    const shared = { name: 'Face', imageStorageObjectId: photo.id, imageSourceUrl: FACE_URL }
    await sync(first, [shared])
    await sync(second, [shared])

    const tombstones = await sync(first, [])

    assert.deepEqual(tombstones, [])
    assert.deepEqual(await statusOf(photo), ['ready'])
  })
})
