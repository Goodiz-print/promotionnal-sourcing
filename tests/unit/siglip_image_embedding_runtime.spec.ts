import { test } from '@japa/runner'
import sharp from 'sharp'
import SiglipImageEmbeddingRuntime from '#services/image_embedding/siglip_image_embedding_runtime'
import { localImageQueryText } from '#shared/helpers/image_embedding'
import { cosineSimilarity } from '#shared/helpers/vectors'
import { LOCAL_IMAGE_EMBEDDING_DIMENSIONS } from '#shared/types/image_search'

/**
 * Contre le **vrai** modèle (SigLIP 2, ~660 Mo téléchargés depuis Hugging Face) :
 * ignoré par défaut, pour que `pnpm test` reste autonome et sans réseau. À lancer
 * à la main après un changement de modèle ou de bibliothèque :
 * `IMAGE_EMBEDDING_MODEL_TEST=1 node ace test unit --files=siglip_image_embedding_runtime.spec.ts`.
 */
const SKIPPED = process.env.IMAGE_EMBEDDING_MODEL_TEST !== '1'
const SKIP_REASON = 'IMAGE_EMBEDDING_MODEL_TEST absent : le vrai modèle n’est pas chargé'

/** Aplat de couleur : la seule chose qu'on puisse fabriquer sans photo de produit. */
function solid(color: { r: number; g: number; b: number }): Promise<Buffer> {
  return sharp({ create: { width: 224, height: 224, channels: 3, background: color } })
    .jpeg()
    .toBuffer()
}

test.group('SiglipImageEmbeddingRuntime (vrai modèle)', (group) => {
  const runtime = new SiglipImageEmbeddingRuntime()
  group.each.timeout(10 * 60_000)

  test('pixelCount lit les dimensions dans l’en-tête, sans charger le modèle', async ({
    assert,
  }) => {
    assert.equal(await runtime.pixelCount(await solid({ r: 0, g: 0, b: 0 })), 224 * 224)
    await assert.rejects(() => runtime.pixelCount(Buffer.from('pas une image')))
  })

  test('image et texte ont la dimension déclarée', async ({ assert }) => {
    const image = await runtime.embedImage(await solid({ r: 220, g: 20, b: 20 }))
    const text = await runtime.embedText(localImageQueryText('Rouge'))

    assert.lengthOf(image, LOCAL_IMAGE_EMBEDDING_DIMENSIONS)
    assert.lengthOf(text, LOCAL_IMAGE_EMBEDDING_DIMENSIONS)
    assert.isTrue(image.every(Number.isFinite))
  }).skip(SKIPPED, SKIP_REASON)

  test('un texte, dans plusieurs langues, se rapproche de l’image qu’il décrit', async ({
    assert,
  }) => {
    const red = await runtime.embedImage(await solid({ r: 220, g: 20, b: 20 }))
    const blue = await runtime.embedImage(await solid({ r: 20, g: 40, b: 220 }))
    const queries = [
      { text: 'une image rouge', closest: red, farthest: blue },
      { text: 'ein rotes Bild', closest: red, farthest: blue },
      { text: 'una imagen azul', closest: blue, farthest: red },
      { text: 'een blauwe afbeelding', closest: blue, farthest: red },
    ]

    const vectors = await Promise.all(
      queries.map(({ text }) => runtime.embedText(localImageQueryText(text)))
    )
    queries.forEach(({ text, closest, farthest }, index) =>
      assert.isAbove(
        cosineSimilarity(vectors[index], closest),
        cosineSimilarity(vectors[index], farthest),
        `« ${text} »`
      )
    )
  }).skip(SKIPPED, SKIP_REASON)
})
