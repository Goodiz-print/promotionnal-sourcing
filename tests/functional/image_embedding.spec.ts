import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import ace from '@adonisjs/core/services/ace'
import emitter from '@adonisjs/core/services/emitter'
import sharp from 'sharp'
import SearchEmbedImages from '../../commands/search_embed_images.js'
import searchConfig from '#config/search'
import { ProductImageFactory } from '#database/factories/product_image_factory'
import { StorageObjectFactory } from '#database/factories/storage_object_factory'
import ProductChanged from '#events/product_changed'
import Product from '#models/product'
import ProductImageEmbedding from '#models/product_image_embedding'
import ImageEmbeddingService from '#services/image_embedding_service'
import ProductIndexService from '#services/product_index_service'
import ProductSearchService from '#services/product_search_service'
import SearchEvaluationService from '#services/search/search_evaluation_service'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import type { ProductImageRole } from '#shared/types/product'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { useFakeImageEmbedding } from '#tests/utils/fake_image_embedding_provider'
import { useFakeStorage } from '#tests/utils/storage'
import { useDatabase } from '#tests/utils/setup'

const VECTOR = [1, 0, 0, 0]

/**
 * Vectorisation des images du catalogue (lot 3, ADR 0007) : fournisseur
 * d'embeddings, stockage Cellar et moteur de recherche sont des faux.
 */
test.group('Embeddings d’image du catalogue', (group) => {
  useDatabase(group, { seed: 'full' })
  const storage = useFakeStorage(group)
  const fake = useFakeImageEmbedding(group)

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  const service = () => app.container.make(ImageEmbeddingService)
  const syncProduct = async (productId: number) => {
    const embeddings = await service()
    return embeddings.syncProduct(productId)
  }
  const formatOf = async (image: Buffer) => {
    const metadata = await sharp(image).metadata()
    return metadata.format
  }
  const product = (slug = 'crayon-hb-bleu') => Product.findByOrFail('slug', slug)

  /** Image de galerie dont le fichier existe sur le faux Cellar. */
  async function imageOf(owner: Product, role: ProductImageRole | null, position = 0) {
    const object = await StorageObjectFactory.create()
    const content = await sharp({
      create: {
        width: 32,
        height: 32,
        channels: 3,
        background: { r: position * 40, g: 90, b: 200 },
      },
    })
      .png()
      .toBuffer()
    storage.driver.objects.set(object.key, { content, mimeType: 'image/png' })
    const image = await ProductImageFactory.merge({
      productId: owner.id,
      storageObjectId: object.id,
      role,
      position,
    }).create()
    return { image, object }
  }

  test('seules les images primary et view stockées sur Cellar sont vectorisées', async ({
    assert,
  }) => {
    const owner = await product()
    const primary = await imageOf(owner, 'primary', 0)
    const view = await imageOf(owner, 'view', 1)
    await imageOf(owner, 'lifestyle', 2)
    await imageOf(owner, 'marked', 3)
    await imageOf(owner, null, 4)
    // Image externe (URL source seule, pas de fichier chez nous) : ignorée.
    await ProductImageFactory.merge({ productId: owner.id, role: 'primary', position: 5 }).create()

    const result = await syncProduct(owner.id)

    assert.deepEqual(result, { embedded: 2, removed: 0, unchanged: 0, failed: 0 })
    const rows = await ProductImageEmbedding.query().orderBy('productImageId')
    assert.sameMembers(
      rows.map((row) => row.productImageId),
      [primary.image.id, view.image.id]
    )
    assert.deepEqual(rows[0].embedding, VECTOR)
    assert.equal(rows[0].model, fake.provider.model)
    assert.equal(rows[0].checksum, primary.object.checksum)
    // Le fichier est normalisé en JPEG avant d'être envoyé au fournisseur.
    assert.lengthOf(fake.provider.imageCalls, 2)
    assert.equal(await formatOf(fake.provider.imageCalls[0]), 'jpeg')
  })

  test('empreinte inchangée : aucun nouvel appel au fournisseur', async ({ assert }) => {
    const owner = await product()
    await imageOf(owner, 'primary')
    const embeddings = await service()
    await embeddings.syncProduct(owner.id)

    const again = await embeddings.syncProduct(owner.id)

    assert.deepEqual(again, { embedded: 0, removed: 0, unchanged: 1, failed: 0 })
    assert.lengthOf(fake.provider.imageCalls, 1)
  })

  test('fichier remplacé (empreinte différente) : le vecteur est recalculé', async ({ assert }) => {
    const owner = await product()
    const { image } = await imageOf(owner, 'primary')
    const embeddings = await service()
    await embeddings.syncProduct(owner.id)
    const replacement = await imageOf(owner, 'lifestyle', 1)
    await image.merge({ storageObjectId: replacement.object.id }).save()
    fake.provider.imageVector = [0, 0, 1, 0]

    const result = await embeddings.syncProduct(owner.id)

    assert.equal(result.embedded, 1)
    const row = await ProductImageEmbedding.findByOrFail('productImageId', image.id)
    assert.deepEqual(row.embedding, [0, 0, 1, 0])
    assert.equal(row.checksum, replacement.object.checksum)
    assert.lengthOf(await ProductImageEmbedding.all(), 1)
  })

  test('changement de modèle : tous les vecteurs sont recalculés', async ({ assert }) => {
    const owner = await product()
    await imageOf(owner, 'primary')
    const embeddings = await service()
    await embeddings.syncProduct(owner.id)
    fake.provider.model = 'fake-multimodal-embed-v2'

    const result = await embeddings.syncProduct(owner.id)

    assert.deepEqual(result, { embedded: 1, removed: 0, unchanged: 0, failed: 0 })
    const row = await ProductImageEmbedding.firstOrFail()
    assert.equal(row.model, 'fake-multimodal-embed-v2')
  })

  test('image passée en lifestyle ou supprimée : son vecteur est retiré', async ({ assert }) => {
    const owner = await product()
    const first = await imageOf(owner, 'primary', 0)
    const second = await imageOf(owner, 'view', 1)
    const embeddings = await service()
    await embeddings.syncProduct(owner.id)

    await first.image.merge({ role: 'lifestyle' }).save()
    await second.image.delete()
    const result = await embeddings.syncProduct(owner.id)

    // La suppression de l'image emporte son vecteur (clé étrangère) ; le
    // changement de rôle est rattrapé par la synchronisation.
    assert.deepEqual(result, { embedded: 0, removed: 1, unchanged: 0, failed: 0 })
    assert.lengthOf(await ProductImageEmbedding.all(), 0)
  })

  test('objet de stockage pas encore prêt : l’image attend', async ({ assert }) => {
    const owner = await product()
    const object = await StorageObjectFactory.apply('pendingUpload').create()
    await ProductImageFactory.merge({
      productId: owner.id,
      storageObjectId: object.id,
      role: 'primary',
    }).create()

    const result = await syncProduct(owner.id)

    assert.deepEqual(result, { embedded: 0, removed: 0, unchanged: 0, failed: 0 })
    assert.lengthOf(fake.provider.imageCalls, 0)
  })

  test('une image en échec est comptée et ne bloque ni les autres ni le retrait des périmés', async ({
    assert,
  }) => {
    const owner = await product()
    const stale = await imageOf(owner, 'view', 0)
    const embeddings = await service()
    await embeddings.syncProduct(owner.id)
    await stale.image.merge({ role: 'lifestyle' }).save()
    // Fichier illisible sur Cellar pour la première image, valide pour la seconde.
    const corrupt = await imageOf(owner, 'primary', 1)
    storage.driver.objects.set(corrupt.object.key, {
      content: Buffer.from('pas une image'),
      mimeType: 'image/png',
    })
    const valid = await imageOf(owner, 'view', 2)

    const result = await embeddings.syncProduct(owner.id)

    assert.deepEqual(result, { embedded: 1, removed: 1, unchanged: 0, failed: 1 })
    const rows = await ProductImageEmbedding.all()
    assert.deepEqual(
      rows.map((row) => row.productImageId),
      [valid.image.id]
    )
  })

  test('vecteur de dimension inattendue ou échec du fournisseur : compté en échec, rien d’enregistré', async ({
    assert,
  }) => {
    const owner = await product()
    await imageOf(owner, 'primary')
    const embeddings = await service()

    fake.provider.imageVector = [1, 0]
    const wrongSize = await embeddings.syncProduct(owner.id)
    assert.equal(wrongSize.failed, 1)
    fake.provider.imageVector = new Error('429')
    const refused = await embeddings.syncProduct(owner.id)
    assert.equal(refused.failed, 1)

    assert.lengthOf(await ProductImageEmbedding.all(), 0)
    // Le fournisseur rétabli, le passage suivant rattrape l'image.
    fake.provider.imageVector = VECTOR
    const recovered = await embeddings.syncProduct(owner.id)
    assert.equal(recovered.embedded, 1)
  })

  test('backfill : un produit en échec n’arrête pas les suivants', async ({ assert }) => {
    const first = await product()
    const second = await product('stylo-bille-bleu')
    const corrupt = await imageOf(first, 'primary')
    storage.driver.objects.set(corrupt.object.key, {
      content: Buffer.from('pas une image'),
      mimeType: 'image/png',
    })
    await imageOf(second, 'primary')
    const [low, high] = [first.id, second.id].sort((a, b) => a - b)
    const batches: number[][] = []

    const embeddings = await service()
    const total = await embeddings.backfill((changed) => {
      batches.push(changed)
    })

    assert.deepEqual(total, { embedded: 1, removed: 0, unchanged: 0, failed: 1 })
    assert.deepEqual(batches, [[second.id]])
    assert.isBelow(low, high)
  })

  test('job : une image en échec n’empêche pas d’indexer les autres', async ({ assert }) => {
    const { default: EmbedProductImagesJob } = await import('#jobs/embed_product_images_job')
    const owner = await product()
    const corrupt = await imageOf(owner, 'primary', 0)
    storage.driver.objects.set(corrupt.object.key, {
      content: Buffer.from('pas une image'),
      mimeType: 'image/png',
    })
    await imageOf(owner, 'view', 1)

    // La file exécute le job sur-le-champ et retient son échec (il sera rejoué) :
    // l'image valide est vectorisée et indexée malgré l'autre.
    await EmbedProductImagesJob.dispatch({ productId: owner.id })

    assert.lengthOf(await ProductImageEmbedding.all(), 1)
    assert.deepEqual(handle.engine.upserted.at(-1)?.[0]._vectors, { image: [VECTOR] })
  })

  test('search:embed-images : des images en échec donnent un code de sortie 1', async ({
    assert,
  }) => {
    const owner = await product()
    await imageOf(owner, 'primary')
    fake.provider.imageVector = new Error('429')

    const command = await ace.create(SearchEmbedImages, [])
    await command.exec()

    assert.equal(command.exitCode, 1)
  })

  test('similarité éteinte : rien n’est vectorisé ni lu', async ({ assert }) => {
    const owner = await product()
    await imageOf(owner, 'primary')
    const embeddings = await service()
    await embeddings.syncProduct(owner.id)
    searchConfig.imageEmbedder.enabled = false

    assert.deepEqual(await embeddings.syncProduct(owner.id), {
      embedded: 0,
      removed: 0,
      unchanged: 0,
      failed: 0,
    })
    const none = await embeddings.vectorsFor([owner.id])
    assert.equal(none.size, 0)
    assert.deepEqual(await embeddings.backfill(), {
      embedded: 0,
      removed: 0,
      unchanged: 0,
      failed: 0,
    })
    assert.lengthOf(fake.provider.imageCalls, 1)
  })

  test('vectorsFor : plusieurs vecteurs par produit, dans l’ordre de la galerie, modèle courant', async ({
    assert,
  }) => {
    const owner = await product()
    const other = await product('stylo-bille-bleu')
    await imageOf(owner, 'view', 1)
    await imageOf(owner, 'primary', 0)
    await imageOf(other, 'primary', 0)
    const embeddings = await service()
    fake.provider.imageVector = [0, 1, 0, 0]
    await embeddings.syncProduct(other.id)
    fake.provider.imageVector = VECTOR
    await embeddings.syncProduct(owner.id)

    const vectors = await embeddings.vectorsFor([owner.id, other.id])
    assert.deepEqual(vectors.get(owner.id), [VECTOR, VECTOR])
    assert.deepEqual(vectors.get(other.id), [[0, 1, 0, 0]])

    // Un vecteur d'un ancien modèle n'est pas fourni à l'index.
    fake.provider.model = 'fake-multimodal-embed-v2'
    const outdated = await embeddings.vectorsFor([owner.id, other.id])
    assert.equal(outdated.size, 0)
    const empty = await embeddings.vectorsFor([])
    assert.equal(empty.size, 0)
  })

  test('backfill : parcourt les produits à images indexables et signale ceux qui ont changé', async ({
    assert,
  }) => {
    const first = await product()
    const second = await product('stylo-bille-bleu')
    const untouched = await product('sac-coton-bleu')
    await imageOf(first, 'primary')
    await imageOf(second, 'view')
    await imageOf(untouched, 'lifestyle')
    const embeddings = await service()
    await embeddings.syncProduct(first.id)
    const batches: number[][] = []

    const total = await embeddings.backfill((changed) => {
      batches.push(changed)
    })

    assert.deepEqual(total, { embedded: 1, removed: 0, unchanged: 1, failed: 0 })
    assert.deepEqual(batches, [[second.id]])
    assert.deepEqual(
      await embeddings.productIdsAfter(0, 10),
      [first.id, second.id].sort((a, b) => a - b)
    )
  })

  test('le document d’index porte les vecteurs de ses images, null sans image', async ({
    assert,
  }) => {
    const owner = await product()
    const bare = await product('stylo-bille-noir')
    await imageOf(owner, 'primary', 0)
    await imageOf(owner, 'view', 1)
    await syncProduct(owner.id)

    const index = await app.container.make(ProductIndexService)
    await index.sync([owner.id, bare.id])

    const documents = handle.engine.upserted.flat()
    const byId = new Map(documents.map((document) => [document.id, document]))
    assert.deepEqual(byId.get(owner.id)?._vectors, { image: [VECTOR, VECTOR] })
    // L'embedder `userProvided` exige que chaque document se prononce.
    assert.deepEqual(byId.get(bare.id)?._vectors, { image: null })
    // Seule la fiche à image vectorisée est candidate d'une recherche par photo.
    assert.isTrue(byId.get(owner.id)?.hasImageVector)
    assert.isFalse(byId.get(bare.id)?.hasImageVector)
  })

  test('similarité éteinte : le document n’a pas de champ _vectors', async ({ assert }) => {
    const owner = await product()
    searchConfig.imageEmbedder.enabled = false

    const index = await app.container.make(ProductIndexService)
    await index.sync([owner.id])

    assert.notProperty(handle.engine.upserted[0][0], '_vectors')
    assert.notProperty(handle.engine.upserted[0][0], 'hasImageVector')
  })

  test('ProductChanged vectorise les images puis réindexe le produit avec ses vecteurs', async ({
    assert,
  }) => {
    const owner = await product()
    await imageOf(owner, 'primary')

    await emitter.emit(ProductChanged, new ProductChanged(owner.id))

    assert.lengthOf(await ProductImageEmbedding.all(), 1)
    const last = handle.engine.upserted.at(-1)!
    assert.deepEqual(last[0]._vectors, { image: [VECTOR] })
    // Rejeu : rien n'a changé, ni appel au fournisseur ni réindexation de plus.
    const writes = handle.engine.upserted.length
    await emitter.emit(ProductChanged, new ProductChanged(owner.id))
    assert.lengthOf(fake.provider.imageCalls, 1)
    assert.equal(handle.engine.upserted.length, writes + 1)
  })

  test('ProductChanged, similarité éteinte : aucune vectorisation mise en file', async ({
    assert,
  }) => {
    const owner = await product()
    await imageOf(owner, 'primary')
    searchConfig.imageEmbedder.enabled = false

    await emitter.emit(ProductChanged, new ProductChanged(owner.id))

    assert.lengthOf(await ProductImageEmbedding.all(), 0)
    assert.lengthOf(fake.provider.imageCalls, 0)
  })

  test('search:embed-images rattrape les images et réindexe les produits changés', async ({
    assert,
  }) => {
    const owner = await product()
    await imageOf(owner, 'primary')

    const command = await ace.create(SearchEmbedImages, [])
    await command.exec()

    command.assertSucceeded()
    assert.lengthOf(await ProductImageEmbedding.all(), 1)
    assert.deepEqual(handle.engine.indexedIds, [owner.id])
    assert.deepEqual(handle.engine.upserted[0][0]._vectors, { image: [VECTOR] })
  })

  test('search:embed-images, similarité éteinte : prévient et ne fait rien', async ({ assert }) => {
    const owner = await product()
    await imageOf(owner, 'primary')
    searchConfig.imageEmbedder.enabled = false

    const command = await ace.create(SearchEmbedImages, [])
    await command.exec()

    command.assertSucceeded()
    assert.lengthOf(await ProductImageEmbedding.all(), 0)
    assert.lengthOf(handle.engine.upserted, 0)
  })

  test('ProductSearchService.similar : recherche vectorielle filtrée, rechargée depuis PostgreSQL', async ({
    assert,
  }) => {
    const owner = await product()
    const hidden = await product('stylo-bille-noir')
    await hidden.merge({ isActive: false }).save()
    handle.engine.hits = { ids: [hidden.id, owner.id], total: 2, scores: [0.9, 0.8] }
    searchConfig.imageEmbedder.scoreThreshold = 0.5
    const search = await app.container.make(ProductSearchService)
    const trace = {}

    const page = await search.similar(
      { ...EMPTY_CATALOGUE_FILTERS, categoryId: owner.categoryId, page: 2, perPage: 12 },
      VECTOR,
      trace
    )

    // Le produit devenu invisible depuis l'indexation est écarté au rechargement.
    assert.deepEqual(
      page?.all().map((found) => found.slug),
      ['crayon-hb-bleu']
    )
    assert.equal(page?.total, 2)
    assert.deepInclude(handle.engine.requests[0], {
      query: '',
      vector: VECTOR,
      semanticRatio: 1,
      rankingScoreThreshold: 0.5,
      page: 2,
      perPage: 12,
    })
    assert.include(handle.engine.requests[0].filter.categoryIds, owner.categoryId)
    assert.deepEqual(trace, { mode: 'semantic', scores: { [hidden.id]: 0.9, [owner.id]: 0.8 } })
  })

  test('ProductSearchService.similar : moteur inerte ou en échec, null sans repli', async ({
    assert,
  }) => {
    const search = await app.container.make(ProductSearchService)
    const options = { ...EMPTY_CATALOGUE_FILTERS, page: 1, perPage: 12 }

    handle.engine.failVector = true
    const failed = {}
    assert.isNull(await search.similar(options, VECTOR, failed))
    assert.deepEqual(failed, { mode: 'unavailable' })
    assert.lengthOf(handle.engine.requests, 1)

    handle.engine.enabled = false
    const inert = {}
    assert.isNull(await search.similar(options, VECTOR, inert))
    assert.deepEqual(inert, { mode: 'unavailable' })
  })

  test('évaluation : une fiche se retrouve par sa propre image, le texte est projeté', async ({
    assert,
  }) => {
    const pen = await product('stylo-bille-bleu')
    await imageOf(pen, 'primary')
    await syncProduct(pen.id)
    handle.engine.respond = () => ({ ids: [pen.id], total: 1, scores: [0.97] })
    const evaluation = await app.container.make(SearchEvaluationService)

    const self = await evaluation.selfImageQueries()
    assert.deepEqual(
      self.map((query) => [query.id, query.imageOf, query.expected, query.rank]),
      [['img-self-stylo-bille-bleu', 'stylo-bille-bleu', ['stylo-bille-bleu'], 3]]
    )

    const report = await evaluation.evaluate([
      ...self,
      { id: 'img-texte', kind: 'image', query: 'stylo bille', expected: ['stylo-bille-bleu'] },
      { id: 'img-sans-vecteur', kind: 'image', query: 'sac', expected: ['sac-coton-bleu'] },
    ])

    const [bySelf, byText, withoutVector] = report.results
    assert.equal(bySelf.status, 'passed')
    assert.deepEqual(bySelf.scores, [0.97])
    assert.equal(byText.status, 'passed')
    assert.equal(withoutVector.status, 'skipped')
    assert.deepEqual(fake.provider.textCalls, ['stylo bille'])
    // Par l'image : le vecteur stocké ; par le texte : celui du fournisseur.
    assert.deepEqual(handle.engine.vectorRequests[0].vector, VECTOR)
    assert.deepEqual(handle.engine.vectorRequests[1].vector, [0, 1, 0, 0])
  })

  test('évaluation : un texte que le fournisseur ne vectorise pas est ignoré, le rapport sort', async ({
    assert,
  }) => {
    const pen = await product('stylo-bille-bleu')
    await imageOf(pen, 'primary')
    await syncProduct(pen.id)
    handle.engine.respond = () => ({ ids: [pen.id], total: 1, scores: [0.97] })
    fake.provider.textVector = new Error('timeout')
    const evaluation = await app.container.make(SearchEvaluationService)

    const report = await evaluation.evaluate([
      { id: 'img-texte', kind: 'image', query: 'stylo bille', expected: ['stylo-bille-bleu'] },
      ...(await evaluation.selfImageQueries()),
    ])

    assert.deepEqual(
      report.results.map((result) => result.status),
      ['skipped', 'passed']
    )
  })

  test('évaluation, similarité éteinte : les requêtes image sont ignorées', async ({ assert }) => {
    searchConfig.imageEmbedder.enabled = false
    const evaluation = await app.container.make(SearchEvaluationService)

    assert.deepEqual(await evaluation.selfImageQueries(), [])
    const report = await evaluation.evaluate([
      { id: 'img-texte', kind: 'image', query: 'stylo bille', expected: ['stylo-bille-bleu'] },
    ])
    assert.equal(report.skipped, 1)
    assert.lengthOf(handle.engine.requests, 0)
  })
})
