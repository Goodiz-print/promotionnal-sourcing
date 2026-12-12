import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import ProductVariant from '#models/product_variant'
import ProductVariantService from '#services/product_variant_service'
import { ProductFactory } from '#database/factories/product_factory'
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
