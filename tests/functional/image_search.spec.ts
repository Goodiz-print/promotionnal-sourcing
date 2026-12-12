import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import sharp from 'sharp'
import aiConfig from '#config/ai'
import searchConfig from '#config/search'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import AttributeValue from '#models/attribute_value'
import Category from '#models/category'
import ImageSearchSession from '#models/image_search_session'
import Product from '#models/product'
import SearchEvent from '#models/search_event'
import { ImageDescriptionFailedError } from '#exceptions/image_search_errors'
import ImageSearchService from '#services/image_search_service'
import ImageSearchSessionStore from '#services/image_search_session_store'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import { combineVectors } from '#shared/helpers/vectors'
import { createMember } from '#tests/utils/organizations'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { useFakeImageDescription } from '#tests/utils/fake_image_description_provider'
import { useFakeImageEmbedding } from '#tests/utils/fake_image_embedding_provider'
import { uploadedFile } from '#tests/utils/storage'
import { useDatabase } from '#tests/utils/setup'
import type { ApiClient } from '@japa/api-client'
import type User from '#models/user'

async function png(): Promise<Buffer> {
  return sharp({
    create: { width: 64, height: 48, channels: 3, background: { r: 200, g: 30, b: 30 } },
  })
    .png()
    .toBuffer()
}

async function buyer() {
  const org = await OrganizationFactory.create()
  return createMember(org, 'owner')
}

/** Envoie une photo (`.png` ou `.gif`, selon son contenu) ; `user` absent : visiteur anonyme. */
async function sendPhoto(client: ApiClient, content: Buffer | string, user?: User) {
  const ext = content === NOT_AN_IMAGE ? 'gif' : 'png'
  const file = await uploadedFile(content, ext)
  const request = client
    .post('/fr/products/image-search')
    .redirects(0)
    .withInertia()
    .withCsrfToken()
    .file('image', file.tmpPath!, { contentType: `image/${ext}` })
  return user ? request.loginAs(user) : request
}

const NOT_AN_IMAGE = 'pas une image'

const locationOf = (response: { header(name: string): unknown }) =>
  new URL(String(response.header('location')), 'http://localhost')

test.group('Recherche par image — envoi d’une photo (similarité active)', (group) => {
  useDatabase(group, { seed: 'full' })
  const description = useFakeImageDescription(group)
  const embedding = useFakeImageEmbedding(group)

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  test('redirige vers le catalogue avec le jeton de session et les filtres déduits', async ({
    client,
    assert,
  }) => {
    const user = await buyer()
    const category = await Category.findByOrFail('slug', 'crayon')
    const blue = await AttributeValue.findByOrFail('slug', 'blue')
    description.provider.response = {
      query: 'crayon bleu',
      categoryId: category.id,
      colorIds: [blue.id, 999_999],
      materialIds: [],
    }

    const response = await sendPhoto(client, await png(), user)

    response.assertStatus(302)
    const location = locationOf(response)
    assert.equal(location.pathname, '/fr/products')
    // Similarité : la photo n'est pas convertie en terme de recherche.
    assert.isFalse(location.searchParams.has('search'))
    assert.equal(location.searchParams.get('categoryId'), String(category.id))
    // Seuls les identifiants du référentiel passent : 999999 est écarté.
    const valueIds = [...location.searchParams]
      .filter(([key]) => key.startsWith('attributeValueIds'))
      .map(([, value]) => value)
    assert.deepEqual(valueIds, [String(blue.id)])

    const session = await ImageSearchSession.findOrFail(location.searchParams.get('image'))
    assert.equal(session.userId, user.id)
    assert.deepEqual(session.embedding, [1, 0, 0, 0])
    assert.equal(session.model, embedding.provider.model)
    assert.deepEqual(session.filters, { categoryId: category.id, attributeValueIds: [blue.id] })
    const ttl = session.expiresAt.diff(DateTime.now(), 'minutes').minutes
    assert.isAbove(ttl, 58)
    assert.isAtMost(ttl, 60)
  })

  test('la photo est normalisée en JPEG, vectorisée et décrite en parallèle, jamais stockée', async ({
    client,
    assert,
  }) => {
    const user = await buyer()

    await sendPhoto(client, await png(), user)

    assert.lengthOf(embedding.provider.imageCalls, 1)
    assert.lengthOf(description.provider.calls, 1)
    const [call] = description.provider.calls
    assert.equal(call.mimeType, 'image/jpeg')
    assert.equal(call.locale, 'fr')
    const metadata = await sharp(call.image).metadata()
    assert.equal(metadata.format, 'jpeg')
    assert.isTrue(call.image.equals(embedding.provider.imageCalls[0]))
    // Référentiel fermé transmis au modèle : catégories, matières, couleurs seulement.
    assert.sameMembers(Object.keys(call.vocabulary), ['categories', 'materials', 'colors'])
    assert.isNotEmpty(call.vocabulary.categories)
    // La session ne garde qu'un vecteur et des filtres : aucune colonne ne porte la photo.
    const stored = await ImageSearchSession.firstOrFail()
    assert.sameMembers(Object.keys(stored.$attributes), [
      'id',
      'userId',
      'embedding',
      'model',
      'filters',
      'expiresAt',
      'createdAt',
    ])
  })

  test('description en échec : la similarité seule, sans filtre déduit', async ({
    client,
    assert,
  }) => {
    description.provider.response = new ImageDescriptionFailedError('boom')
    const user = await buyer()

    const response = await sendPhoto(client, await png(), user)

    const location = locationOf(response)
    assert.isTrue(location.searchParams.has('image'))
    assert.isFalse(location.searchParams.has('search'))
    assert.isFalse(location.searchParams.has('categoryId'))
  })

  test('embeddings en échec : repli sur les mots-clés de la description', async ({
    client,
    assert,
  }) => {
    embedding.provider.imageVector = new Error('503')
    const user = await buyer()

    const response = await sendPhoto(client, await png(), user)

    const location = locationOf(response)
    assert.equal(location.searchParams.get('search'), 'gourde inox')
    const session = await ImageSearchSession.findOrFail(location.searchParams.get('image'))
    assert.isNull(session.embedding)
    assert.isNull(session.model)
  })

  test('un vecteur de dimension inattendue n’est pas gardé', async ({ client, assert }) => {
    embedding.provider.imageVector = [1, 0]
    const user = await buyer()

    const response = await sendPhoto(client, await png(), user)

    assert.equal(locationOf(response).searchParams.get('search'), 'gourde inox')
    const stored = await ImageSearchSession.firstOrFail()
    assert.isNull(stored.embedding)
  })

  test('embeddings et description en échec : retour à la page, aucune session', async ({
    client,
    assert,
  }) => {
    embedding.provider.imageVector = new Error('503')
    description.provider.response = new ImageDescriptionFailedError('boom')
    const user = await buyer()

    const response = await sendPhoto(client, await png(), user)

    response.assertStatus(302)
    assert.isFalse(locationOf(response).searchParams.has('image'))
    response.assertFlashMessage(
      'error',
      "Nous n'avons pas pu analyser cette photo. Réessayez ou saisissez votre recherche."
    )
    assert.lengthOf(await ImageSearchSession.all(), 0)
  })

  test('description coupée : la similarité suffit', async ({ client, assert }) => {
    aiConfig.vision.enabled = false
    const user = await buyer()

    const response = await sendPhoto(client, await png(), user)

    assert.isTrue(locationOf(response).searchParams.has('image'))
    assert.lengthOf(description.provider.calls, 0)
    assert.lengthOf(embedding.provider.imageCalls, 1)
  })
})

test.group('Recherche par image — envoi d’une photo (similarité éteinte)', (group) => {
  useDatabase(group, { seed: 'full' })
  const fake = useFakeImageDescription(group)

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  test('la description devient le terme de recherche, la session n’a pas de vecteur', async ({
    client,
    assert,
  }) => {
    const user = await buyer()

    const response = await sendPhoto(client, await png(), user)

    response.assertStatus(302)
    const location = locationOf(response)
    assert.equal(location.pathname, '/fr/products')
    assert.equal(location.searchParams.get('search'), 'gourde inox')
    const session = await ImageSearchSession.findOrFail(location.searchParams.get('image'))
    assert.isNull(session.embedding)
    assert.isFalse(searchConfig.imageEmbedder.enabled)
  })

  test('un visiteur anonyme est renvoyé vers la connexion, sans appel IA', async ({
    client,
    assert,
  }) => {
    const response = await sendPhoto(client, await png())

    response.assertStatus(302)
    assert.include(response.header('location'), 'login')
    assert.lengthOf(fake.provider.calls, 0)
  })

  test('un compte à l’e-mail non vérifié n’envoie pas de photo', async ({ client, assert }) => {
    const unverified = await UserFactory.apply('unverified').create()

    const response = await sendPhoto(client, await png(), unverified)

    response.assertStatus(302)
    assert.notInclude(String(response.header('location')), 'image=')
    assert.lengthOf(fake.provider.calls, 0)
  })

  test('un fichier d’un type non accepté est refusé', async ({ client, assert }) => {
    const response = await sendPhoto(client, NOT_AN_IMAGE, await buyer())

    response.assertStatus(302)
    assert.lengthOf(fake.provider.calls, 0)
    assert.lengthOf(await ImageSearchSession.all(), 0)
  })

  test('un contenu illisible malgré l’extension .png est refusé', async ({ client, assert }) => {
    const response = await sendPhoto(client, '<html>pas une image</html>', await buyer())

    response.assertStatus(302)
    assert.isFalse(locationOf(response).searchParams.has('image'))
    // Le type réel du fichier est lu dans son contenu : la validation le refuse.
    assert.property(response.flashMessages().inputErrorsBag, 'image')
    assert.lengthOf(fake.provider.calls, 0)
  })

  test('une image tronquée (en-tête PNG valide, contenu illisible) est refusée au décodage', async ({
    client,
    assert,
  }) => {
    const image = await png()
    const truncated = image.subarray(0, 60)

    const response = await sendPhoto(client, truncated, await buyer())

    response.assertStatus(302)
    assert.isFalse(locationOf(response).searchParams.has('image'))
    response.assertFlashMessage('error', "Ce fichier n'est pas une image exploitable.")
    assert.lengthOf(fake.provider.calls, 0)
    assert.lengthOf(await ImageSearchSession.all(), 0)
  })

  test('une image qui déclare trop de pixels est refusée avant décodage', async ({
    client,
    assert,
  }) => {
    // ≈ 42 Mpx de couleur unie : léger une fois compressé, mais au-delà de la limite.
    const huge = await sharp({
      create: { width: 6500, height: 6500, channels: 3, background: { r: 10, g: 10, b: 10 } },
    })
      .png()
      .toBuffer()

    const response = await sendPhoto(client, huge, await buyer())

    response.assertStatus(302)
    assert.isFalse(locationOf(response).searchParams.has('image'))
    assert.lengthOf(fake.provider.calls, 0)
  })

  test('un échec du modèle renvoie à la page sans lancer de recherche', async ({
    client,
    assert,
  }) => {
    fake.provider.response = new ImageDescriptionFailedError('boom')

    const response = await sendPhoto(client, await png(), await buyer())

    response.assertStatus(302)
    assert.isFalse(locationOf(response).searchParams.has('image'))
  })

  test('fonction désactivée : aucun appel au modèle', async ({ client, assert }) => {
    aiConfig.vision.enabled = false

    const response = await sendPhoto(client, await png(), await buyer())

    response.assertStatus(302)
    assert.isFalse(locationOf(response).searchParams.has('image'))
    response.assertFlashMessage(
      'error',
      "La recherche par image n'est pas disponible pour le moment."
    )
    assert.lengthOf(fake.provider.calls, 0)
  })

  test('accès au bouton : actif pour un compte vérifié, invitation pour un visiteur', async ({
    client,
  }) => {
    const connected = await client
      .get('/fr/products')
      .withInertia()
      .loginAs(await buyer())
    connected.assertInertiaPropsContains({ imageSearchAccess: 'enabled' })

    const anonymous = await client.get('/fr/products').withInertia()
    anonymous.assertInertiaPropsContains({ imageSearchAccess: 'login' })

    const unverified = await UserFactory.apply('unverified').create()
    const pending = await client.get('/fr/products').withInertia().loginAs(unverified)
    pending.assertInertiaPropsContains({ imageSearchAccess: 'off' })
  })

  test('fonction indisponible : pas de bouton, même pour un visiteur', async ({ client }) => {
    aiConfig.vision.enabled = false

    const response = await client.get('/fr/products').withInertia()

    response.assertInertiaPropsContains({ imageSearchAccess: 'off' })
  })
})

test.group('Recherche par image — catalogue avec une session', (group) => {
  useDatabase(group, { seed: 'full' })
  useFakeImageDescription(group)
  const embedding = useFakeImageEmbedding(group)

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  async function sessionFor(user: User, vector: number[] | null = [1, 0, 0, 0]) {
    const store = await app.container.make(ImageSearchSessionStore)
    return store.create({
      userId: user.id,
      embedding: vector,
      model: vector ? 'fake-multimodal-embed' : null,
      filters: { categoryId: null, attributeValueIds: [] },
    })
  }

  test('la photo est cherchée par son vecteur, sans mots-clés', async ({ client, assert }) => {
    const user = await buyer()
    const session = await sessionFor(user)
    const product = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    handle.engine.hits = { ids: [product.id], total: 1 }

    const response = await client
      .get('/fr/products')
      .qs({ image: session.id })
      .withInertia()
      .loginAs(user)

    response.assertInertiaPropsContains({
      imageSearch: { active: true, mode: 'similarity', expired: false },
      searchUnavailable: false,
    })
    assert.equal(response.inertiaProps.products.meta.total, 1)
    assert.equal(response.inertiaProps.products.data[0].slug, 'crayon-hb-bleu')
    assert.equal(response.inertiaProps.filters.imageSearchId, session.id)
    const [request] = handle.engine.vectorRequests
    assert.deepEqual(request.vector, [1, 0, 0, 0])
    assert.equal(request.query, '')
    // Aucun texte saisi : le fournisseur d'embeddings n'est pas rappelé.
    assert.lengthOf(embedding.provider.textCalls, 0)
  })

  test('image + texte : vecteur combiné pondéré, filtres appliqués normalement', async ({
    client,
    assert,
  }) => {
    const user = await buyer()
    const session = await sessionFor(user)
    const category = await Category.findByOrFail('slug', 'crayon')

    await client
      .get('/fr/products')
      .qs({ image: session.id, search: 'bleu', categoryId: category.id })
      .withInertia()
      .loginAs(user)

    assert.deepEqual(embedding.provider.textCalls, ['bleu'])
    const [request] = handle.engine.vectorRequests
    assert.deepEqual(
      request.vector,
      combineVectors([1, 0, 0, 0], [0, 1, 0, 0], searchConfig.imageEmbedder.textWeight)
    )
    assert.include(request.filter.categoryIds, category.id)
    // La photo domine : sa composante reste la plus forte.
    assert.isAbove(request.vector![0], request.vector![1])
  })

  test('texte non vectorisable : la photo seule est cherchée', async ({ client, assert }) => {
    embedding.provider.textVector = new Error('rate limited')
    const user = await buyer()
    const session = await sessionFor(user)

    const response = await client
      .get('/fr/products')
      .qs({ image: session.id, search: 'bleu' })
      .withInertia()
      .loginAs(user)

    response.assertInertiaPropsContains({ searchUnavailable: false })
    assert.deepEqual(handle.engine.vectorRequests[0].vector, [1, 0, 0, 0])
  })

  test('le vecteur du texte est mis en cache : une seule vectorisation pour le même terme', async ({
    client,
    assert,
  }) => {
    const user = await buyer()
    const session = await sessionFor(user)
    const visit = (query: object) =>
      client
        .get('/fr/products')
        .qs({ image: session.id, ...query })
        .withInertia()
        .loginAs(user)

    await visit({ search: 'bleu' })
    await visit({ search: '  BLEU ', page: 2 })
    await visit({ search: 'rouge' })

    assert.deepEqual(embedding.provider.textCalls, ['bleu', 'rouge'])
    assert.lengthOf(handle.engine.vectorRequests, 3)
  })

  test('fournisseur lent sur le texte : délai court, la photo seule, rien en cache', async ({
    client,
    assert,
  }) => {
    searchConfig.imageEmbedder.textTimeoutMs = 20
    embedding.provider.textDelayMs = 200
    const user = await buyer()
    const session = await sessionFor(user)

    await client
      .get('/fr/products')
      .qs({ image: session.id, search: 'bleu' })
      .withInertia()
      .loginAs(user)
    embedding.provider.textDelayMs = 0
    await client
      .get('/fr/products')
      .qs({ image: session.id, search: 'bleu' })
      .withInertia()
      .loginAs(user)

    assert.deepEqual(handle.engine.vectorRequests[0].vector, [1, 0, 0, 0])
    // L'échec n'a pas été mis en cache : le second passage revectorise et combine.
    assert.lengthOf(embedding.provider.textCalls, 2)
    assert.notDeepEqual(handle.engine.vectorRequests[1].vector, [1, 0, 0, 0])
  })

  test('vecteur d’un autre modèle que le modèle courant : la session est ignorée', async ({
    client,
    assert,
  }) => {
    const user = await buyer()
    const session = await sessionFor(user)
    embedding.provider.model = 'fake-multimodal-embed-v2'

    const response = await client
      .get('/fr/products')
      .qs({ image: session.id })
      .withInertia()
      .loginAs(user)

    response.assertInertiaPropsContains({
      imageSearch: { active: false, mode: null, expired: true },
    })
    assert.lengthOf(handle.engine.vectorRequests, 0)
  })

  test('par similarité, les compteurs de facettes ne sont pas cadrés par le terme saisi', async ({
    client,
    assert,
  }) => {
    const user = await buyer()
    const session = await sessionFor(user)

    await client
      .get('/fr/products')
      .qs({ image: session.id, search: 'cadeau client' })
      .withInertia()
      .loginAs(user)

    assert.isNotEmpty(handle.engine.facetRequests)
    assert.isTrue(handle.engine.facetRequests.every((request) => request.query === ''))
  })

  test('sans photo, les compteurs de facettes restent cadrés par le terme', async ({
    client,
    assert,
  }) => {
    await client
      .get('/fr/products')
      .qs({ search: 'crayon' })
      .withInertia()
      .loginAs(await buyer())

    assert.isNotEmpty(handle.engine.facetRequests)
    assert.isTrue(handle.engine.facetRequests.every((request) => request.query === 'crayon'))
  })

  test('le jeton d’un autre compte, périmé, inconnu ou anonyme est ignoré', async ({
    client,
    assert,
  }) => {
    const owner = await buyer()
    const other = await buyer()
    const session = await sessionFor(owner)
    const expired = { imageSearch: { active: false, mode: null, expired: true } }

    const foreign = await client
      .get('/fr/products')
      .qs({ image: session.id })
      .withInertia()
      .loginAs(other)
    foreign.assertInertiaPropsContains(expired)

    const anonymous = await client.get('/fr/products').qs({ image: session.id }).withInertia()
    anonymous.assertInertiaPropsContains(expired)

    const unknown = await client
      .get('/fr/products')
      .qs({ image: '0b0f7c1e-5a52-4c7e-9d0a-2f6f3f1c9a10' })
      .withInertia()
      .loginAs(owner)
    unknown.assertInertiaPropsContains(expired)

    session.expiresAt = DateTime.now().minus({ minutes: 1 })
    await session.save()
    const late = await client
      .get('/fr/products')
      .qs({ image: session.id })
      .withInertia()
      .loginAs(owner)
    late.assertInertiaPropsContains(expired)

    assert.lengthOf(handle.engine.vectorRequests, 0)
  })

  test('un jeton malformé n’est pas une recherche par image', async ({ client }) => {
    const response = await client
      .get('/fr/products')
      .qs({ image: 'photo' })
      .withInertia()
      .loginAs(await buyer())

    response.assertInertiaPropsContains({
      imageSearch: { active: false, mode: null, expired: false },
    })
  })

  test('session sans vecteur (repli) : recherche par terme, pastille active', async ({
    client,
    assert,
  }) => {
    const user = await buyer()
    const session = await sessionFor(user, null)

    const response = await client
      .get('/fr/products')
      .qs({ image: session.id, search: 'gourde inox' })
      .withInertia()
      .loginAs(user)

    response.assertInertiaPropsContains({
      imageSearch: { active: true, mode: 'keywords', expired: false },
    })
    assert.lengthOf(handle.engine.vectorRequests, 0)
    assert.equal(handle.engine.requests[0].query, 'gourde inox')
  })

  test('moteur sans embedder image : recherche indisponible, pas de repli par mots-clés', async ({
    client,
    assert,
  }) => {
    handle.engine.failVector = true
    const user = await buyer()
    const session = await sessionFor(user)

    const response = await client
      .get('/fr/products')
      .qs({ image: session.id })
      .withInertia()
      .loginAs(user)

    response.assertInertiaPropsContains({ searchUnavailable: true })
    assert.lengthOf(handle.engine.requests, 1)
  })

  test('zéro résultat par similarité : aucune piste calculée sur le terme', async ({
    client,
    assert,
  }) => {
    const user = await buyer()
    const session = await sessionFor(user)

    const response = await client
      .get('/fr/products')
      .qs({ image: session.id, search: 'bleu' })
      .withInertia()
      .loginAs(user)

    assert.deepEqual(response.inertiaProps.searchFallback, {
      relaxations: [],
      nearby: [],
      categories: [],
    })
    assert.lengthOf(handle.engine.requests, 1)
  })

  test('journal : source catalogue_image, mode sémantique, jeton jamais enregistré', async ({
    client,
    assert,
  }) => {
    const user = await buyer()
    const session = await sessionFor(user)

    await client.get('/fr/products').qs({ image: session.id }).withInertia().loginAs(user)

    const event = await SearchEvent.firstOrFail()
    assert.equal(event.source, 'catalogue_image')
    assert.equal(event.mode, 'semantic')
    assert.isNull(event.query)
    assert.deepEqual(event.filters, {})
  })

  test('journal : session de repli avec terme, source catalogue_image', async ({
    client,
    assert,
  }) => {
    const user = await buyer()
    const session = await sessionFor(user, null)

    await client
      .get('/fr/products')
      .qs({ image: session.id, search: 'gourde inox' })
      .withInertia()
      .loginAs(user)

    const event = await SearchEvent.firstOrFail()
    assert.equal(event.source, 'catalogue_image')
    assert.equal(event.query, 'gourde inox')
  })

  test('journal : un jeton ignoré ne fait pas une recherche par image', async ({
    client,
    assert,
  }) => {
    await client
      .get('/fr/products')
      .qs({ search: 'stylo', image: '0b0f7c1e-5a52-4c7e-9d0a-2f6f3f1c9a10' })
      .withInertia()
      .loginAs(await buyer())

    const event = await SearchEvent.firstOrFail()
    assert.equal(event.source, 'catalogue')
  })
})

test.group('Recherche par image — service et sessions', (group) => {
  useDatabase(group, { seed: 'full' })
  useFakeImageDescription(group)
  const embedding = useFakeImageEmbedding(group)

  const service = () => app.container.make(ImageSearchService)
  const store = () => app.container.make(ImageSearchSessionStore)
  const NO_FILTERS = { categoryId: null, attributeValueIds: [] }

  test('resolve : sans jeton, pas de recherche par image', async ({ assert }) => {
    const images = await service()
    const context = await images.resolve(EMPTY_CATALOGUE_FILTERS, await buyer())

    assert.deepEqual(context, {
      state: { active: false, mode: null, expired: false },
      vector: null,
    })
  })

  test('resolve : similarité éteinte après coup, la session vaut repli', async ({ assert }) => {
    const user = await buyer()
    const sessions = await store()
    const session = await sessions.create({
      userId: user.id,
      embedding: [1, 0, 0, 0],
      model: 'm',
      filters: NO_FILTERS,
    })
    searchConfig.imageEmbedder.enabled = false

    const images = await service()
    const context = await images.resolve(
      { ...EMPTY_CATALOGUE_FILTERS, imageSearchId: session.id },
      user
    )

    assert.deepEqual(context, {
      state: { active: true, mode: 'keywords', expired: false },
      vector: null,
    })
  })

  test('queryVector : sans texte, le vecteur de la photo tel quel', async ({ assert }) => {
    const images = await service()

    assert.deepEqual(await images.queryVector([1, 0, 0, 0], null), [1, 0, 0, 0])
    assert.deepEqual(await images.queryVector([1, 0, 0, 0], '   '), [1, 0, 0, 0])
    assert.lengthOf(embedding.provider.textCalls, 0)
  })

  test('store.find : relit les filtres, refuse un autre compte et une session échue', async ({
    assert,
  }) => {
    const user = await buyer()
    const other = await buyer()
    const sessions = await store()
    const session = await sessions.create({
      userId: user.id,
      embedding: null,
      model: null,
      filters: { categoryId: 4, attributeValueIds: [7] },
    })

    const found = await sessions.find(session.id, user.id)
    assert.deepEqual(found?.filters, { categoryId: 4, attributeValueIds: [7] })
    assert.isNull(found?.embedding ?? null)
    assert.isNull(await sessions.find(session.id, other.id))
    assert.isNull(await sessions.find(session.id, user.id, DateTime.now().plus({ minutes: 61 })))
  })

  test('store.purge : supprime les sessions échues, garde les autres', async ({ assert }) => {
    const user = await buyer()
    const sessions = await store()
    const input = { userId: user.id, embedding: null, model: null, filters: NO_FILTERS }
    const old = await sessions.create(input, DateTime.now().minus({ hours: 2 }))
    const fresh = await sessions.create(input)

    assert.equal(await sessions.purge(), 1)
    assert.isNull(await ImageSearchSession.find(old.id))
    assert.isNotNull(await ImageSearchSession.find(fresh.id))
    assert.equal(await sessions.purge(), 0)
  })

  test('le job de purge nocturne supprime les sessions échues', async ({ assert }) => {
    const { default: PurgeImageSearchSessionsJob } =
      await import('#jobs/purge_image_search_sessions_job')
    const user = await buyer()
    const sessions = await store()
    await sessions.create(
      { userId: user.id, embedding: null, model: null, filters: NO_FILTERS },
      DateTime.now().minus({ hours: 2 })
    )

    await PurgeImageSearchSessionsJob.dispatch({})

    assert.lengthOf(await ImageSearchSession.all(), 0)
  })

  test('supprimer un compte supprime ses sessions', async ({ assert }) => {
    const user = await buyer()
    const sessions = await store()
    await sessions.create({
      userId: user.id,
      embedding: [1, 0, 0, 0],
      model: 'm',
      filters: NO_FILTERS,
    })

    await user.delete()

    assert.lengthOf(await ImageSearchSession.all(), 0)
  })
})
