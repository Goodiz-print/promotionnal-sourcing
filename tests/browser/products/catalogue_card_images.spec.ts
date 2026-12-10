import { test } from '@japa/runner'
import sharp from 'sharp'
import type { BrowserContext, Locator, Page } from 'playwright'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'

const CDN = 'https://cellar.test/test-bucket/promotionnal-sourcing/test'
const ORIGINAL = `${CDN}/original.jpg`
const CARD = `${CDN}/card.webp`
const NO_VARIANT = `${CDN}/sans-variante.jpg`

/** Image servie pour toute URL du faux Cellar ; les URL demandées sont relevées. */
async function serveImages(context: BrowserContext): Promise<string[]> {
  const body = await sharp({
    create: { width: 400, height: 400, channels: 3, background: '#3366cc' },
  })
    .png()
    .toBuffer()
  const requested: string[] = []
  await context.route(`${CDN}/**`, (route) => {
    requested.push(route.request().url())
    return route.fulfill({ status: 200, contentType: 'image/png', body })
  })
  return requested
}

function cardImage(page: Page, src: string): Locator {
  return page.locator(`[data-testid="product-card-image"][src="${src}"]`)
}

/** Ce que le test lit d'une balise `<img>` (pas de lib DOM côté Node). */
interface ImageElement {
  complete: boolean
  naturalWidth: number
  addEventListener(type: 'load' | 'error', listener: () => void): void
}

/**
 * L'image est décodée (pas d'image cassée) : largeur naturelle non nulle. On
 * l'amène à l'écran (chargement différé) puis on attend sa fin de chargement.
 */
async function isLoaded(image: Locator): Promise<boolean> {
  await image.scrollIntoViewIfNeeded()
  return image.evaluate((element) => {
    const img = element as unknown as ImageElement
    const decoded = () => img.complete && img.naturalWidth > 0
    if (img.complete) return decoded()
    return new Promise<boolean>((resolve) => {
      img.addEventListener('load', () => resolve(decoded()))
      img.addEventListener('error', () => resolve(false))
    })
  })
}

/**
 * Cartes du catalogue (#334) : la variante `card` (400 px) de l'image
 * principale est affichée en différé, avec dimensions explicites ; l'original
 * n'est jamais téléchargé. Sans variante, repli sur l'original.
 */
test.group('Catalogue — image des cartes', (group) => {
  useBrowserApp(group)

  test('affiche la variante card, repli sur l’original sans variante', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const organization = await OrganizationFactory.apply('supplier').create()
    const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
    await ProductFactory.merge([
      { supplierId: supplier.id, imageUrl: ORIGINAL, cardImageUrl: CARD },
      { supplierId: supplier.id, imageUrl: NO_VARIANT, cardImageUrl: null },
    ])
      .with('category')
      .createMany(2)

    const requested = await serveImages(browserContext)
    const page = await visit('/fr/products')

    const card = cardImage(page, CARD)
    await card.waitFor({ state: 'attached' })
    assert.include(await card.evaluate((element) => element.outerHTML), 'loading="lazy"')
    assert.equal(await card.getAttribute('decoding'), 'async')
    assert.equal(await card.getAttribute('width'), '400')
    assert.equal(await card.getAttribute('height'), '400')
    assert.isTrue(await isLoaded(card))

    const fallback = cardImage(page, NO_VARIANT)
    assert.isTrue(await isLoaded(fallback))

    assert.equal(await page.locator('[data-testid="product-card-image"]').count(), 2)
    assert.notInclude(requested, ORIGINAL)
  })
})
