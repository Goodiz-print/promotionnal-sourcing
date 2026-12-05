import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import sharp from 'sharp'
import type { Page } from 'playwright'
import aiConfig from '#config/ai'
import searchConfig from '#config/search'
import { ProductImageFactory } from '#database/factories/product_image_factory'
import { StorageObjectFactory } from '#database/factories/storage_object_factory'
import Product from '#models/product'
import ImageEmbeddingProvider from '#services/image_embedding/image_embedding_provider'
import ImageEmbeddingService from '#services/image_embedding_service'
import ProductIndexService from '#services/product_index_service'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { seededDevUser } from '#tests/utils/organizations'

/**
 * Photo + texte de bout en bout, **sans aucun faux** sur le chemin de recherche :
 * vrai modèle d'image local (SigLIP 2, exécuté dans l'application) et vrai
 * Meilisearch. Seuls Cellar (faux en mémoire) et la description de la photo par
 * un modèle de langage (coupée : aucune photo ne sort) sont neutralisés.
 *
 * Ignorée par défaut, pour que `pnpm test` reste autonome : il faut Meilisearch,
 * la similarité allumée dès le démarrage et le modèle (~660 Mo, téléchargé depuis
 * Hugging Face au premier passage) :
 *
 * `MEILISEARCH_HOST=… MEILISEARCH_API_KEY=… IMAGE_EMBEDDING_ENABLED=true \
 *  IMAGE_EMBEDDING_MODEL_TEST=1 node ace test browser \
 *  --files=tests/browser/search/image_search_local_model.spec.ts`
 *
 * Le seed n'a pas de photo : le test donne à trois fiches un aplat de couleur,
 * la seule image fabricable sans photo de produit. Les écarts de score entre
 * couleurs ont été mesurés avec le modèle épinglé (photo rouge : 0,99 contre
 * 0,93 ; photo grise + un mot de couleur : 0,82 contre 0,80).
 */
const { imageEmbedder } = searchConfig
const SKIPPED =
  process.env.IMAGE_EMBEDDING_MODEL_TEST !== '1' ||
  !searchConfig.enabled ||
  !imageEmbedder.enabled ||
  imageEmbedder.provider !== 'local'
const SKIP_REASON =
  'IMAGE_EMBEDDING_MODEL_TEST, MEILISEARCH_HOST ou IMAGE_EMBEDDING_ENABLED absent : vrai modèle et vrai Meilisearch requis'

const SEARCH_LABEL = 'Rechercher un produit'
const RED = 'crayon-hb-bleu'
const BLUE = 'gourde-sport-tritan'
const GREEN = 'stylo-bille-noir'
const COLOURS: Record<string, string> = { [RED]: '#cc2222', [BLUE]: '#2233cc', [GREEN]: '#22aa33' }

const searchField = (page: Page) => page.getByRole('combobox', { name: SEARCH_LABEL })
const photoChip = (page: Page) => page.getByTestId('search-image-chip')
const param = (page: Page, name: string) => new URL(page.url()).searchParams.get(name)

function solid(background: string, width: number, height: number): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer()
}

/** Slugs des fiches de la grille, dans l'ordre d'affichage, sans doublon. */
async function gridSlugs(page: Page): Promise<string[]> {
  const hrefs = await page
    .locator('main a[href*="/fr/products/"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))
  return [...new Set(hrefs.map((href) => href.split('/products/')[1]?.split(/[?#]/)[0] ?? ''))]
}

/** Attend que la première fiche de la grille soit `slug` (le classement a changé). */
async function waitForFirst(page: Page, slug: string): Promise<void> {
  await page
    .locator('main a[href*="/fr/products/"]')
    .first()
    .and(page.locator(`a[href*="/products/${slug}"]`))
    .waitFor({ timeout: 30_000 })
}

async function sendPhoto(page: Page, background: string): Promise<void> {
  await page.getByRole('button', { name: 'Rechercher par image' }).click()
  await page.getByTestId('search-image-panel').waitFor({ state: 'visible' })
  await page.getByTestId('search-image-input').setInputFiles({
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: await solid(background, 300, 200),
  })
  await page.waitForURL((url) => url.pathname === '/fr/products' && url.searchParams.has('image'), {
    timeout: 120_000,
  })
  await photoChip(page).waitFor({ state: 'visible' })
}

test.group('Recherche par image — vrai modèle local et vrai Meilisearch', (group) => {
  const browserApp = useBrowserApp(group, { seed: 'full' })
  group.each.timeout(15 * 60_000)

  /** Donne à `slug` une image principale de la couleur voulue, stockée sur le faux Cellar. */
  async function givePhoto(slug: string): Promise<number> {
    const product = await Product.findByOrFail('slug', slug)
    const object = await StorageObjectFactory.create()
    const content = await solid(COLOURS[slug], 400, 400)
    browserApp.storage.objects.set(object.key, { content, mimeType: 'image/png' })
    await ProductImageFactory.merge({
      productId: product.id,
      storageObjectId: object.id,
      role: 'primary',
    }).create()
    return product.id
  }

  group.each.setup(async () => {
    if (SKIPPED) return () => {}
    // Aucune photo ne part chez un modèle de langage : la similarité seule.
    const vision = aiConfig.vision.enabled
    aiConfig.vision.enabled = false

    const ids = await Promise.all(Object.keys(COLOURS).map(givePhoto))
    const embeddings = await app.container.make(ImageEmbeddingService)
    const synced = await Promise.all(ids.map((id) => embeddings.syncProduct(id)))
    if (synced.some((result) => result.embedded !== 1)) throw new Error('images non vectorisées')
    const index = await app.container.make(ProductIndexService)
    await index.reindexAll()
    // Le modèle de texte se charge au premier appel : hors du délai court de la recherche.
    const provider = await app.container.make(ImageEmbeddingProvider)
    await provider.embedText('couleur')

    return () => {
      aiConfig.vision.enabled = vision
    }
  })

  test('une photo rouge remonte la fiche à l’image rouge, et le classement survit au rechargement', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/dashboard')

    await sendPhoto(page, '#dd3030')

    await page.getByText('Résultats visuellement proches de votre photo.').waitFor()
    await waitForFirst(page, RED)
    // Les fiches à image vectorisée passent devant ; celles sans image suivent
    // (aucun seuil de score tant que la distribution n'est pas mesurée).
    const ranked = await gridSlugs(page)
    assert.sameMembers(ranked.slice(0, 3), [RED, BLUE, GREEN])
    assert.isNull(param(page, 'search'))

    await page.reload()
    await waitForHydration(page)
    await photoChip(page).waitFor({ state: 'visible' })
    const reloaded = await gridSlugs(page)
    assert.equal(reloaded[0], RED)
  }).skip(SKIPPED, SKIP_REASON)

  test('photo neutre + un mot, en allemand puis en français : le mot départage les fiches', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/dashboard')

    await sendPhoto(page, '#888888')
    const token = param(page, 'image')

    // Allemand : « blau » fait passer la fiche bleue en tête, la photo reste.
    await searchField(page).fill('blau')
    await page.waitForURL((url) => url.searchParams.get('search') === 'blau')
    await waitForFirst(page, BLUE)
    assert.equal(param(page, 'image'), token)

    // Français : « rouge » fait passer la fiche rouge en tête, sans traduction.
    await searchField(page).fill('rouge')
    await page.waitForURL((url) => url.searchParams.get('search') === 'rouge')
    await waitForFirst(page, RED)

    // Persistance : l'URL porte la photo et le mot, le classement est le même après rechargement.
    await page.reload()
    await waitForHydration(page)
    await photoChip(page).waitFor({ state: 'visible' })
    assert.equal(await searchField(page).inputValue(), 'rouge')
    const reloaded = await gridSlugs(page)
    assert.equal(reloaded[0], RED)
    assert.sameMembers(reloaded.slice(0, 3), [RED, BLUE, GREEN])
  }).skip(SKIPPED, SKIP_REASON)
})
