import { test } from '@japa/runner'
import sharp from 'sharp'
import type { Page } from 'playwright'
import searchConfig from '#config/search'
import Product from '#models/product'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { assertToast } from '#tests/browser/utils/pages'
import { seededDevUser } from '#tests/utils/organizations'
import { useFakeImageDescription } from '#tests/utils/fake_image_description_provider'
import { useFakeImageEmbedding } from '#tests/utils/fake_image_embedding_provider'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'

const SEARCH_LABEL = 'Rechercher un produit'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const searchField = (page: Page) => page.getByRole('combobox', { name: SEARCH_LABEL })
const cameraButton = (page: Page) => page.getByRole('button', { name: 'Rechercher par image' })
const imagePanel = (page: Page) => page.getByTestId('search-image-panel')
const photoChip = (page: Page) => page.getByTestId('search-image-chip')
const param = (page: Page, name: string) => new URL(page.url()).searchParams.get(name)

/** Petite photo PNG unie, fabriquée à la volée. */
function photo(): Promise<Buffer> {
  return sharp({ create: { width: 64, height: 48, channels: 3, background: '#3366cc' } })
    .png()
    .toBuffer()
}

/** Ouvre le panneau de la barre et y choisit une photo : l'envoi part aussitôt. */
async function sendPhoto(page: Page): Promise<void> {
  await cameraButton(page).click()
  await imagePanel(page).waitFor({ state: 'visible' })
  await page
    .getByTestId('search-image-input')
    .setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: await photo() })
}

/** Moteur factice qui renvoie `crayon-hb-bleu`, restauré en fin de test. */
async function installEngine(): Promise<FakeEngineHandle> {
  const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
  const handle = installFakeEngine(true)
  handle.engine.hits = { ids: [product.id], total: 1 }
  return handle
}

/**
 * Recherche par image (lot 3) depuis la barre de recherche globale. Seed `full` ;
 * moteur de recherche, modèle vision et fournisseur d'embeddings d'image factices
 * (aucun appel réseau).
 */
test.group('Recherche par image — similarité visuelle', (group) => {
  useBrowserApp(group, { seed: 'full' })
  useFakeImageDescription(group)
  const fake = useFakeImageEmbedding(group)

  let handle: FakeEngineHandle
  group.each.setup(async () => {
    handle = await installEngine()
    return () => handle.restore()
  })

  test('une photo envoyée ouvre le catalogue par similarité ; pastille retirable et persistante', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/dashboard')

    await sendPhoto(page)

    // Le serveur ouvre la session puis redirige : l'URL porte son jeton, sans terme.
    await page.waitForURL((url) => url.pathname === '/fr/products' && url.searchParams.has('image'))
    const token = param(page, 'image')
    assert.match(token ?? '', UUID)
    assert.isNull(param(page, 'search'))

    await photoChip(page).waitFor({ state: 'visible' })
    // La miniature est fabriquée dans le navigateur, jamais relue depuis le serveur.
    await page.getByTestId('search-image-thumbnail').waitFor({ state: 'visible' })
    await imagePanel(page).waitFor({ state: 'detached' })
    await page.getByText('Résultats visuellement proches de votre photo.').waitFor()
    await page.getByTestId('catalogue-count').getByText('1 produit').waitFor({ state: 'visible' })
    // Le produit rendu par le moteur factice est dans la grille.
    await page.locator('a[href$="/products/crayon-hb-bleu"]').first().waitFor({ state: 'visible' })
    assert.lengthOf(fake.provider.imageCalls, 1)
    assert.isAbove(handle.engine.vectorRequests.length, 0)
    assert.deepEqual(handle.engine.vectorRequests.at(-1)?.vector, [1, 0, 0, 0])

    // Affinage par texte : la frappe garde la photo et ajoute le terme.
    const before = handle.engine.vectorRequests.length
    await searchField(page).fill('bleu')
    await page.waitForURL((url) => url.searchParams.get('search') === 'bleu')
    assert.equal(param(page, 'image'), token)
    assert.include(fake.provider.textCalls, 'bleu')
    assert.isAbove(handle.engine.vectorRequests.length, before)
    await photoChip(page).waitFor({ state: 'visible' })

    // Persistance : après rechargement complet, la pastille et sa miniature sont là.
    await page.reload()
    await waitForHydration(page)
    await photoChip(page).waitFor({ state: 'visible' })
    await page.getByTestId('search-image-thumbnail').waitFor({ state: 'visible' })
    assert.equal(param(page, 'image'), token)
    assert.equal(await searchField(page).inputValue(), 'bleu')

    // Retrait de la pastille : la photo quitte l'URL, le terme reste.
    await page.getByRole('button', { name: 'Retirer la photo de la recherche' }).click()
    await page.waitForURL((url) => !url.searchParams.has('image'))
    await photoChip(page).waitFor({ state: 'detached' })
    assert.equal(param(page, 'search'), 'bleu')
    assert.isUndefined(handle.engine.requests.at(-1)?.vector)

    await page.reload()
    await waitForHydration(page)
    assert.equal(await photoChip(page).count(), 0)
    assert.isNull(param(page, 'image'))
    assert.equal(await searchField(page).inputValue(), 'bleu')
  })
})

test.group('Recherche par image — repli par mots-clés', (group) => {
  useBrowserApp(group, { seed: 'full' })
  const fake = useFakeImageDescription(group)

  let handle: FakeEngineHandle
  group.each.setup(async () => {
    // Similarité éteinte : seule la description de la photo est disponible.
    const enabled = searchConfig.imageEmbedder.enabled
    searchConfig.imageEmbedder.enabled = false
    handle = await installEngine()
    return () => {
      searchConfig.imageEmbedder.enabled = enabled
      handle.restore()
    }
  })

  test('la description de la photo devient le terme de recherche, modifiable', async ({
    visit,
    assert,
    browserContext,
  }) => {
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/dashboard')

    await sendPhoto(page)

    await page.waitForURL((url) => url.searchParams.get('search') === 'gourde inox')
    await page.assertPath('/fr/products')
    assert.match(param(page, 'image') ?? '', UUID)
    await page.getByText('Résultats pour votre photo : « gourde inox ».').waitFor()
    await photoChip(page).waitFor({ state: 'visible' })
    assert.equal(await searchField(page).inputValue(), 'gourde inox')
    assert.lengthOf(fake.provider.calls, 1)
    assert.lengthOf(handle.engine.vectorRequests, 0)

    // Persistance : l'URL porte la recherche, le bandeau survit au rechargement.
    await page.reload()
    await waitForHydration(page)
    await page.getByText('Résultats pour votre photo : « gourde inox ».').waitFor()
    await photoChip(page).waitFor({ state: 'visible' })
  })

  test('photo que le modèle ne sait pas décrire : message, panneau toujours ouvert', async ({
    visit,
    assert,
    browserContext,
  }) => {
    fake.provider.response = new Error('provider down')
    await browserContext.loginAs(await seededDevUser('promotionnal-sourcing'))
    const page = await visit('/fr/dashboard')

    await sendPhoto(page)

    await assertToast(page, "Nous n'avons pas pu analyser cette photo")
    await page.assertPath('/fr/dashboard')
    // Le panneau reste ouvert, prêt pour une autre photo.
    await page.getByRole('button', { name: 'Choisir une photo' }).waitFor({ state: 'visible' })
    assert.equal(await photoChip(page).count(), 0)
  })
})

test.group('Recherche par image — visiteur anonyme', (group) => {
  useBrowserApp(group, { seed: 'full' })
  useFakeImageDescription(group)

  let handle: FakeEngineHandle
  group.each.setup(async () => {
    handle = await installEngine()
    return () => handle.restore()
  })

  test('le bouton invite à se connecter, sans champ fichier', async ({ visit, assert }) => {
    const page = await visit('/fr/products')

    await cameraButton(page).click()

    const panel = imagePanel(page)
    await panel.getByText("Connectez-vous pour rechercher à partir d'une photo.").waitFor()
    assert.equal(await page.getByRole('search').locator('input[type="file"]').count(), 0)

    await panel.getByRole('link', { name: 'Connexion' }).click()
    await page.waitForURL((url) => url.pathname === '/fr/login')
    await page.getByRole('button', { name: 'Se connecter', exact: true }).waitFor()
  })
})
