import { test } from '@japa/runner'
import {
  NO_EMBEDDING_SYNC,
  addSyncResults,
  textVectorCacheKey,
  embeddingFromResponse,
  groupVectorsByProduct,
  exceedsPixelLimit,
  imageEmbeddingInput,
  localImageQueryText,
} from '#shared/helpers/image_embedding'

test.group('Helpers embeddings d’image', () => {
  test('imageEmbeddingInput : l’image en URL data base64', ({ assert }) => {
    const image = Buffer.from('jpeg')
    assert.deepEqual(imageEmbeddingInput(image, 'image/jpeg'), {
      type: 'image_url',
      image_url: `data:image/jpeg;base64,${image.toString('base64')}`,
    })
  })

  test('embeddingFromResponse : premier vecteur d’une réponse au format OpenAI', ({ assert }) => {
    assert.deepEqual(embeddingFromResponse({ data: [{ embedding: [0.1, 0.2] }] }, 2), [0.1, 0.2])
  })

  test('embeddingFromResponse : forme ou dimension inattendue, null', ({ assert }) => {
    assert.isNull(embeddingFromResponse({ data: [{ embedding: [0.1, 0.2] }] }, 3))
    assert.isNull(embeddingFromResponse({ data: [{ embedding: [0.1, 'x'] }] }, 2))
    assert.isNull(embeddingFromResponse({ data: [] }, 2))
    assert.isNull(embeddingFromResponse({ data: 'nope' }, 2))
    assert.isNull(embeddingFromResponse({ error: 'rate limited' }, 2))
    assert.isNull(embeddingFromResponse(undefined, 2))
  })

  test('groupVectorsByProduct : plusieurs vecteurs par produit, dans l’ordre', ({ assert }) => {
    const grouped = groupVectorsByProduct([
      { productId: 1, embedding: [1, 0] },
      { productId: 2, embedding: [0, 1] },
      { productId: 1, embedding: [1, 1] },
    ])
    assert.deepEqual(grouped.get(1), [
      [1, 0],
      [1, 1],
    ])
    assert.deepEqual(grouped.get(2), [[0, 1]])
    assert.isUndefined(grouped.get(3))
  })

  test('addSyncResults : somme champ par champ', ({ assert }) => {
    assert.deepEqual(
      addSyncResults(
        { embedded: 1, removed: 2, unchanged: 3, failed: 4 },
        { embedded: 10, removed: 20, unchanged: 30, failed: 40 }
      ),
      { embedded: 11, removed: 22, unchanged: 33, failed: 44 }
    )
  })

  test('NO_EMBEDDING_SYNC : bilan vide, élément neutre de la somme', ({ assert }) => {
    const result = { embedded: 1, removed: 2, unchanged: 3, failed: 4 }
    assert.deepEqual(addSyncResults(NO_EMBEDDING_SYNC, result), result)
  })

  test('textVectorCacheKey : modèle et texte normalisé (casse, espaces)', ({ assert }) => {
    assert.equal(textVectorCacheKey('m1', '  Gourde   BLEUE '), 'm1:gourde bleue')
    assert.notEqual(textVectorCacheKey('m1', 'gourde'), textVectorCacheKey('m2', 'gourde'))
  })

  test('exceedsPixelLimit : au-delà de la limite, ou compte invalide', ({ assert }) => {
    assert.isFalse(exceedsPixelLimit(1, 100))
    assert.isFalse(exceedsPixelLimit(100, 100))
    assert.isTrue(exceedsPixelLimit(101, 100))
    assert.isTrue(exceedsPixelLimit(0, 100))
    assert.isTrue(exceedsPixelLimit(Number.NaN, 100))
    assert.isTrue(exceedsPixelLimit(Number.POSITIVE_INFINITY, 100))
  })

  test('localImageQueryText : minuscules et espaces resserrés', ({ assert }) => {
    assert.equal(localImageQueryText('  Ein  Blauer\tRegenschirm '), 'ein blauer regenschirm')
    assert.equal(localImageQueryText('ÉTÉ'), 'été')
    assert.equal(localImageQueryText('   '), '')
  })
})
