import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { ProductFactory } from '#database/factories/product_factory'
import { AdCampaignFactory } from '#database/factories/ad_campaign_factory'
import QuoteCartItem from '#models/quote_cart_item'
import ProductTransformer from '#transformers/product_transformer'
import SupplierProductListTransformer from '#transformers/supplier_product_list_transformer'
import SearchPreviewTransformer from '#transformers/search_preview_transformer'
import QuoteCartItemTransformer from '#transformers/quote_cart_item_transformer'
import AdCampaignTransformer from '#transformers/ad_campaign_transformer'
import type Product from '#models/product'

/**
 * Image des cartes et vignettes (#334) : chaque transformer de liste expose la
 * variante `card` (400 px) de l'image principale, avec repli sur l'original
 * tant qu'elle n'est pas générée, et rien sans image principale.
 */
const ORIGINAL = 'https://cdn.test/promotionnal-sourcing/test/original.jpg'
const CARD = 'https://cdn.test/promotionnal-sourcing/test/card.webp'

interface ImageCase {
  label: string
  imageUrl: string | null
  cardImageUrl: string | null
  expected: string | null
}

const CASES: ImageCase[] = [
  { label: 'variante card générée', imageUrl: ORIGINAL, cardImageUrl: CARD, expected: CARD },
  {
    label: 'variante manquante : original',
    imageUrl: ORIGINAL,
    cardImageUrl: null,
    expected: ORIGINAL,
  },
  { label: 'sans image principale : null', imageUrl: null, cardImageUrl: CARD, expected: null },
]

async function product({ imageUrl, cardImageUrl }: ImageCase): Promise<Product> {
  const row = await ProductFactory.merge({
    id: 12,
    supplierId: 3,
    categoryId: 4,
    slug: 'mug-bleu',
    imageUrl,
    cardImageUrl,
    createdAt: DateTime.fromISO('2026-12-01T10:00:00.000Z', { zone: 'utc' }),
  }).make()
  ;(
    [
      'translations',
      'images',
      'variants',
      'priceTiers',
      'markingPositions',
      'markingPriceTiers',
    ] as const
  ).forEach((relation) => row.$setRelated(relation, []))
  return row
}

test.group('Transformers produit — image de carte (#334)', () => {
  test('ProductTransformer : {label}')
    .with(CASES)
    .run(async ({ assert }, row) => {
      const output = new ProductTransformer(await product(row), 'fr').toObject()

      assert.equal(output.cardImageUrl, row.expected)
      // L'original reste exposé tel quel (repli de la galerie de la fiche).
      assert.equal(output.imageUrl, row.imageUrl)
    })

  test('SupplierProductListTransformer : {label}')
    .with(CASES)
    .run(async ({ assert }, row) => {
      const output = new SupplierProductListTransformer(await product(row), 'fr').toObject()

      assert.equal(output.cardImageUrl, row.expected)
    })

  test('SearchPreviewTransformer : {label}')
    .with(CASES)
    .run(async ({ assert }, row) => {
      const output = new SearchPreviewTransformer(await product(row), 'fr').toObject()

      assert.equal(output.imageUrl, row.expected)
      assert.notProperty(output, 'cardImageUrl')
    })

  test('QuoteCartItemTransformer : {label}')
    .with(CASES)
    .run(async ({ assert }, row) => {
      const item = new QuoteCartItem().merge({ id: 1, productId: 12, quantity: 100 })
      item.$setRelated('product', await product(row))

      const output = new QuoteCartItemTransformer(item, 'fr').toObject()

      assert.equal(output.imageUrl, row.expected)
    })

  test('AdCampaignTransformer : {label}')
    .with(CASES)
    .run(async ({ assert }, row) => {
      const campaign = await AdCampaignFactory.merge({ id: 5, productId: 12 }).make()
      campaign.$setRelated('product', await product(row))
      const stats = { impressions: 0, clicks: 0, billedClicks: 0, spentCents: 0 }

      const output = new AdCampaignTransformer(campaign, stats, 'fr').toObject()

      assert.equal(output.productImageUrl, row.expected)
    })
})
