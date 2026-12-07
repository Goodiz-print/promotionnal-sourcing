import app from '@adonisjs/core/services/app'
import searchConfig from '#config/search'
import ImageEmbeddingProvider from '#services/image_embedding/image_embedding_provider'
import TextVectorCache from '#services/image_embedding/text_vector_cache'
import type { Group } from '@japa/runner/core'

/** Dimension des vecteurs du faux : petite, pour des assertions lisibles. */
export const FAKE_EMBEDDING_DIMENSIONS = 4

/**
 * Faux fournisseur d'embeddings d'image : rend les vecteurs qu'on lui a donnés
 * et mémorise les appels, sans aucun appel réseau.
 */
export class FakeImageEmbeddingProvider extends ImageEmbeddingProvider {
  model = 'fake-multimodal-embed'
  dimensions = FAKE_EMBEDDING_DIMENSIONS
  /** Réponse de `embedImage` ; `Error` pour simuler un échec du fournisseur. */
  imageVector: number[] | Error = [1, 0, 0, 0]
  /** Réponse de `embedText` ; `Error` pour simuler un échec du fournisseur. */
  textVector: number[] | Error = [0, 1, 0, 0]
  imageCalls: Buffer[] = []
  textCalls: string[] = []
  /** Délai (ms) avant la réponse de `embedText`, pour simuler un fournisseur lent. */
  textDelayMs = 0

  async embedImage(image: Buffer): Promise<number[]> {
    this.imageCalls.push(image)
    if (this.imageVector instanceof Error) throw this.imageVector
    return this.imageVector
  }

  async embedText(text: string): Promise<number[]> {
    this.textCalls.push(text)
    if (this.textDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.textDelayMs))
    if (this.textVector instanceof Error) throw this.textVector
    return this.textVector
  }
}

/**
 * Active la similarité visuelle (`searchConfig.imageEmbedder.enabled`) avec un
 * faux fournisseur le temps de chaque test du groupe ; la configuration
 * d'origine est restaurée ensuite.
 */
export function useFakeImageEmbedding(group: Group): {
  readonly provider: FakeImageEmbeddingProvider
} {
  const state = { provider: new FakeImageEmbeddingProvider() }

  group.each.setup(async () => {
    const previous = { ...searchConfig.imageEmbedder }
    state.provider = new FakeImageEmbeddingProvider()
    searchConfig.imageEmbedder.enabled = true
    app.container.swap(ImageEmbeddingProvider, () => state.provider)
    // Cache des vecteurs de texte : singleton du conteneur, vidé entre deux tests.
    const cache = await app.container.make(TextVectorCache)
    cache.clear()
    return () => {
      Object.assign(searchConfig.imageEmbedder, previous)
      app.container.restore(ImageEmbeddingProvider)
    }
  })

  return {
    get provider() {
      return state.provider
    },
  }
}
