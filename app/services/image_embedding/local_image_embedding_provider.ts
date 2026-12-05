import { inject } from '@adonisjs/core'
import searchConfig from '#config/search'
import { ImageEmbeddingFailedError } from '#exceptions/image_search_errors'
import ImageEmbeddingProvider from '#services/image_embedding/image_embedding_provider'
import LocalImageEmbeddingRuntime from '#services/image_embedding/local_image_embedding_runtime'
import { localImageQueryText } from '#shared/helpers/image_embedding'
import { isVector, normalizeVector } from '#shared/helpers/vectors'

/**
 * Embeddings d'image calculés **dans l'application** par un modèle ouvert
 * (`IMAGE_EMBEDDING_PROVIDER=local`, le défaut) : ni clé, ni appel payant, et
 * aucune photo envoyée à un prestataire. Le modèle est multilingue : un texte
 * dans n'importe quelle langue du site affine une photo sans traduction.
 *
 * Le calcul est délégué à `LocalImageEmbeddingRuntime` ; ce fournisseur prépare
 * le texte, vérifie la dimension et normalise (Meilisearch compare des cosinus).
 */
@inject()
export default class LocalImageEmbeddingProvider extends ImageEmbeddingProvider {
  readonly model = searchConfig.imageEmbedder.model
  readonly dimensions = searchConfig.imageEmbedder.dimensions

  constructor(private runtime: LocalImageEmbeddingRuntime) {
    super()
  }

  embedImage(image: Buffer): Promise<number[]> {
    return this.checked(() => this.runtime.embedImage(image))
  }

  embedText(text: string): Promise<number[]> {
    return this.checked(() => this.runtime.embedText(localImageQueryText(text)))
  }

  /** Toute panne du modèle (téléchargement, mémoire, image illisible) devient une erreur métier. */
  private async checked(compute: () => Promise<number[]>): Promise<number[]> {
    const vector = await compute().catch((error: unknown) => {
      throw new ImageEmbeddingFailedError(error instanceof Error ? error.message : 'model error')
    })
    if (!isVector(vector, this.dimensions)) {
      throw new ImageEmbeddingFailedError('unexpected vector shape')
    }
    return normalizeVector(vector)
  }
}
