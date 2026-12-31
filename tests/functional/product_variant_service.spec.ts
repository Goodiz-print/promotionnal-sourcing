import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import logger from '@adonisjs/core/services/logger'
import ProductVariant from '#models/product_variant'
import ProductVariantAttribute from '#models/product_variant_attribute'
import ProductVariantService from '#services/product_variant_service'
import { ProductFactory } from '#database/factories/product_factory'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { AttributeValueFactory } from '#database/factories/attribute_value_factory'
import { useDatabase } from '#tests/utils/setup'
import type Product from '#models/product'
import type { ProductPriceTierInput, ProductVariantInput } from '#shared/types/product'

/** Synchronise variantes (et paliers) dans une transaction, comme l'appelant réel. */
async function sync(
  product: Product,
  variants: ProductVariantInput[] | undefined,
  priceTiers?: ProductPriceTierInput[]
) {
  const service = await app.container.make(ProductVariantService)
  await db.transaction((trx) => service.sync(trx, product, variants, priceTiers))
}

function variantsOf(product: Product) {
  return ProductVariant.query().where('productId', product.id).orderBy('sku')
}

/** Fin de validité du prix de la première variante (`AAAA-MM-JJ` ou `null`). */
function firstValidity(product: Product): Promise<string | null> {
  return variantsOf(product).then(([variant]) => variant.priceValidUntil?.toISODate() ?? null)
}

test.group('ProductVariantService — sync', (group) => {
  useDatabase(group, { seed: 'none' })

  test('crée les variantes avec les champs de flux fournis', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, [
      {
        sku: 'A-WH',
        stockQuantity: 0,
        stockStatus: 'on_order',
        colorLabel: 'Blanc',
        colorCode: 'WH',
        pantone: 'White C',
        nextArrivalDate: '2027-01-15',
        nextArrivalQty: 1500,
      },
    ])

    const [variant] = await variantsOf(product)
    assert.include(variant.serialize(), {
      sku: 'A-WH',
      isActive: true,
      stockStatus: 'on_order',
      colorLabel: 'Blanc',
      colorCode: 'WH',
      pantone: 'White C',
      nextArrivalQty: 1500,
    })
    assert.equal(variant.nextArrivalDate?.toISODate(), '2027-01-15')
  })

  test('saisie sans champ de flux (formulaire) : colonnes à null à la création', async ({
    assert,
  }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, [{ sku: 'A-1', gtin: '1234567890123' }])

    const [variant] = await variantsOf(product)
    assert.include(variant.serialize(), {
      gtin: '1234567890123',
      colorLabel: null,
      colorCode: null,
      pantone: null,
      nextArrivalDate: null,
      nextArrivalQty: null,
      priceValidUntil: null,
    })
  })

  test('mise à jour par SKU : undefined = inchangé, null = effacé', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, [
      {
        sku: 'A-WH',
        colorLabel: 'Blanc',
        colorCode: 'WH',
        pantone: 'White C',
        nextArrivalDate: '2027-01-15',
        nextArrivalQty: 1500,
      },
    ])
    const [created] = await variantsOf(product)

    // Formulaire fournisseur : il ne connaît pas ces champs et ne les envoie pas.
    await sync(product, [{ sku: 'A-WH', isActive: false }])
    const [untouched] = await variantsOf(product)
    assert.equal(untouched.id, created.id)
    assert.include(untouched.serialize(), {
      isActive: false,
      colorLabel: 'Blanc',
      colorCode: 'WH',
      pantone: 'White C',
      nextArrivalQty: 1500,
    })
    assert.equal(untouched.nextArrivalDate?.toISODate(), '2027-01-15')

    // Import : le flux n'annonce plus de réassort ni de Pantone.
    await sync(product, [
      { sku: 'A-WH', colorLabel: 'Blanc cassé', pantone: null, nextArrivalDate: null },
    ])
    const [cleared] = await variantsOf(product)
    assert.include(cleared.serialize(), {
      colorLabel: 'Blanc cassé',
      colorCode: 'WH',
      pantone: null,
      nextArrivalDate: null,
      nextArrivalQty: 1500,
    })
  })

  test('date de réassort invalide : effacée plutôt que rejetée', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, [{ sku: 'A-1', nextArrivalDate: '2027-02-30' }])

    const [variant] = await variantsOf(product)
    assert.isNull(variant.nextArrivalDate)
  })

  test('supprime les variantes absentes et recalcule la fourchette de prix', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, [{ sku: 'A-1' }, { sku: 'A-2' }])
    await sync(
      product,
      [{ sku: 'A-2' }],
      [
        { minQuantity: 100, unitPrice: 2 },
        { variantSku: 'A-2', minQuantity: 100, unitPrice: 1.5 },
      ]
    )

    const variants = await variantsOf(product)
    assert.deepEqual(
      variants.map((variant) => variant.sku),
      ['A-2']
    )
    await product.refresh()
    assert.deepEqual([Number(product.priceMin), Number(product.priceMax)], [1.5, 2])
  })

  test('variants undefined : rien ne change', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, [{ sku: 'A-1', colorLabel: 'Bleu' }])
    await sync(product, undefined)

    const [variant] = await variantsOf(product)
    assert.equal(variant.colorLabel, 'Bleu')
  })

  test('fin de validité du prix : écrite, inchangée sans valeur, effacée à null', async ({
    assert,
  }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, [{ sku: 'A-1', priceValidUntil: '2027-01-31' }])
    assert.equal(await firstValidity(product), '2027-01-31')

    // Formulaire : champ non envoyé, date conservée.
    await sync(product, [{ sku: 'A-1', gtin: '1234567890123' }])
    assert.equal(await firstValidity(product), '2027-01-31')

    // Import : SKU absent du flux de prix, date effacée ; date invalide, effacée aussi.
    await sync(product, [{ sku: 'A-1', priceValidUntil: null }])
    assert.isNull(await firstValidity(product))
    await sync(product, [{ sku: 'A-1', priceValidUntil: '2027-02-30' }])
    assert.isNull(await firstValidity(product))
  })

  test('validité des prix du produit : la plus proche des variantes actives', async ({
    assert,
  }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, [
      { sku: 'A-1', priceValidUntil: '2027-03-31' },
      { sku: 'A-2', priceValidUntil: '2027-01-31' },
      { sku: 'A-3', priceValidUntil: null },
    ])
    await product.refresh()
    assert.equal(product.priceValidUntil?.toISODate(), '2027-01-31')

    // Une variante désactivée ne compte plus.
    await sync(product, [
      { sku: 'A-1', priceValidUntil: '2027-03-31' },
      { sku: 'A-2', isActive: false, priceValidUntil: '2027-01-31' },
      { sku: 'A-3', priceValidUntil: null },
    ])
    await product.refresh()
    assert.equal(product.priceValidUntil?.toISODate(), '2027-03-31')

    // Plus aucune date : null.
    await sync(product, [{ sku: 'A-3', priceValidUntil: null }])
    await product.refresh()
    assert.isNull(product.priceValidUntil)
  })

  test('variants undefined : validité des prix du produit inchangée', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await sync(product, [{ sku: 'A-1', priceValidUntil: '2027-01-31' }])
    await sync(product, undefined, [{ minQuantity: 1, unitPrice: 2 }])
    await product.refresh()
    assert.equal(product.priceValidUntil?.toISODate(), '2027-01-31')
  })

  test('SKU en double : erreur de validation, rien d’écrit', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').create()
    await assert.rejects(() => sync(product, [{ sku: 'A-1' }, { sku: 'A-1' }]))
    assert.lengthOf(await variantsOf(product), 0)
  })
})

test.group('ProductVariantService — axes de déclinaison', (group) => {
  useDatabase(group, { seed: 'none' })

  /** Taille (axe, deux valeurs) et matière (liste ordinaire). */
  async function axesFixture() {
    const product = await ProductFactory.with('supplier').with('category').create()
    const size = await AttributeFactory.merge({ isVariantAxis: true }).create()
    const [small, large] = await AttributeValueFactory.merge({ attributeId: size.id }).createMany(2)
    const material = await AttributeFactory.create()
    const cotton = await AttributeValueFactory.merge({ attributeId: material.id }).create()
    return { product, small, large, cotton }
  }

  async function valueIdsOf(product: Product): Promise<number[]> {
    const [variant] = await variantsOf(product)
    const rows = await ProductVariantAttribute.query().where('variantId', variant.id)
    return rows.map((row) => row.attributeValueId)
  }

  /** Code de l'erreur levée par une synchronisation, `null` si elle passe. */
  async function failureCode(run: () => Promise<unknown>): Promise<string | null> {
    try {
      await run()
      return null
    } catch (error) {
      return (error as { code?: string }).code ?? null
    }
  }

  /** Avertissements du logger applicatif émis pendant `run`. */
  async function warningsDuring(run: () => Promise<unknown>): Promise<unknown[]> {
    const warnings: unknown[] = []
    const warn = logger.warn
    logger.warn = ((payload: unknown) => warnings.push(payload)) as typeof logger.warn
    try {
      await run()
    } finally {
      logger.warn = warn
    }
    return warnings
  }

  test('écrit la valeur d’un axe, ignore celle d’un attribut qui n’en est pas un', async ({
    assert,
  }) => {
    const data = await axesFixture()

    const warnings = await warningsDuring(() =>
      sync(data.product, [{ sku: 'T-S', attributeValueIds: [data.small.id, data.cotton.id] }])
    )

    assert.deepEqual(await valueIdsOf(data.product), [data.small.id])
    // Trace : un axe décoché ne fait pas disparaître les valeurs sans signal.
    assert.deepEqual(warnings, [{ productId: data.product.id, sku: 'T-S', ignored: 1 }])
  })

  test('aucune valeur ignorée : aucun avertissement', async ({ assert }) => {
    const data = await axesFixture()

    const warnings = await warningsDuring(() =>
      sync(data.product, [{ sku: 'T-S', attributeValueIds: [data.small.id] }])
    )

    assert.deepEqual(warnings, [])
  })

  test('réenregistrer une déclinaison retire une ancienne valeur hors axe', async ({ assert }) => {
    const data = await axesFixture()
    await sync(data.product, [{ sku: 'T-S', attributeValueIds: [data.small.id] }])
    const [variant] = await variantsOf(data.product)
    await ProductVariantAttribute.create({
      variantId: variant.id,
      attributeId: data.cotton.attributeId,
      attributeValueId: data.cotton.id,
    })

    await sync(data.product, [{ sku: 'T-S', attributeValueIds: [data.large.id, data.cotton.id] }])

    assert.deepEqual(await valueIdsOf(data.product), [data.large.id])
  })

  test('valeur inconnue : refusée, même mêlée à un axe', async ({ assert }) => {
    const data = await axesFixture()

    const code = await failureCode(() =>
      sync(data.product, [{ sku: 'T-S', attributeValueIds: [data.small.id, 999_999_999] }])
    )

    assert.equal(code, 'E_VALIDATION_ERROR')
    assert.lengthOf(await variantsOf(data.product), 0)
  })

  test('deux valeurs du même axe : refusées', async ({ assert }) => {
    const data = await axesFixture()

    const code = await failureCode(() =>
      sync(data.product, [{ sku: 'T-S', attributeValueIds: [data.small.id, data.large.id] }])
    )

    assert.equal(code, 'E_VALIDATION_ERROR')
  })

  test('deux valeurs d’un attribut hors axe : ignorées, sans erreur', async ({ assert }) => {
    const data = await axesFixture()
    const linen = await AttributeValueFactory.merge({
      attributeId: data.cotton.attributeId,
    }).create()

    await sync(data.product, [{ sku: 'T-S', attributeValueIds: [data.cotton.id, linen.id] }])

    assert.deepEqual(await valueIdsOf(data.product), [])
  })
})
