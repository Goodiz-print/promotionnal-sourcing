import { ImageEmbeddingFailedError } from '#exceptions/image_search_errors'
import ImageEmbeddingProvider from '#services/image_embedding/image_embedding_provider'
import { IMAGE_EMBEDDING_DIMENSIONS } from '#shared/types/image_search'

/**
 * Fournisseur inerte, lié par défaut (`IMAGE_EMBEDDING_ENABLED` absent) : la
 * similarité visuelle est éteinte, la recherche par image retombe sur les
 * mots-clés de la description. Les appelants vérifient
 * `searchConfig.imageEmbedder.enabled` avant d'appeler ; un appel malgré tout
 * est une erreur, pas un vecteur vide.
 */
export default class NullImageEmbeddingProvider extends ImageEmbeddingProvider {
  readonly model = ''
  readonly dimensions = IMAGE_EMBEDDING_DIMENSIONS

  async embedImage(_image: Buffer): Promise<number[]> {
    throw new ImageEmbeddingFailedError('image embeddings are disabled')
  }

  async embedText(_text: string): Promise<number[]> {
    throw new ImageEmbeddingFailedError('image embeddings are disabled')
  }
}
