import searchConfig from '#config/search'
import { ImageEmbeddingFailedError } from '#exceptions/image_search_errors'
import ImageEmbeddingProvider from '#services/image_embedding/image_embedding_provider'
import { embeddingFromResponse, imageEmbeddingInput } from '#shared/helpers/image_embedding'
import type { EmbeddingInput, HttpFetch } from '#shared/types/image_embedding'

/**
 * Embeddings d'image par Mistral Multimodal Embed (1024 dimensions), sur
 * l'endpoint `/v1/embeddings` (format OpenAI : `input` reçoit un lot,
 * `data[].embedding` les vecteurs).
 *
 * ⚠️ **Non vérifié contre l'API réelle** : à l'écriture de ce pilote, la
 * documentation officielle ne confirmait pas que le modèle est exposé par l'API
 * hébergée (poids ouverts publiés, pas d'identifiant de modèle API). Le format de
 * l'entrée image (`imageEmbeddingInput`) reprend celui des images de l'API de
 * conversation Mistral. D'où : aucun modèle par défaut, activation explicite
 * (`IMAGE_EMBEDDING_ENABLED` + `MISTRAL_IMAGE_EMBED_MODEL`), et une URL
 * configurable (`MISTRAL_IMAGE_EMBED_URL`) pour viser un déploiement privé du
 * modèle. Voir ADR 0007.
 *
 * `http` est injectable pour les tests (aucun appel réseau).
 */
export default class MistralImageEmbeddingProvider extends ImageEmbeddingProvider {
  readonly model = searchConfig.imageEmbedder.model
  readonly dimensions = searchConfig.imageEmbedder.dimensions

  constructor(private http: HttpFetch = fetch) {
    super()
  }

  embedImage(image: Buffer): Promise<number[]> {
    return this.embed(imageEmbeddingInput(image, 'image/jpeg'))
  }

  embedText(text: string): Promise<number[]> {
    return this.embed(text)
  }

  private async embed(input: EmbeddingInput): Promise<number[]> {
    const response = await this.request(input).catch((error: unknown) => {
      throw new ImageEmbeddingFailedError(error instanceof Error ? error.message : 'API error')
    })
    if (!response.ok) throw new ImageEmbeddingFailedError(`HTTP ${response.status}`)

    const body: unknown = await response.json().catch(() => undefined)
    const vector = embeddingFromResponse(body, this.dimensions)
    if (!vector) throw new ImageEmbeddingFailedError('unexpected response shape')
    return vector
  }

  private request(input: EmbeddingInput) {
    const { url, apiKey, timeoutMs } = searchConfig.imageEmbedder
    return this.http(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({ model: this.model, input: [input] }),
      signal: AbortSignal.timeout(timeoutMs),
    })
  }
}
