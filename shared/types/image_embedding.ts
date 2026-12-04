/** Entrée image de l'API d'embeddings : même forme que les images de l'API de conversation Mistral. */
export interface ImageEmbeddingChunk {
  type: 'image_url'
  image_url: string
}

/** Une entrée de l'API d'embeddings : un texte, ou une image. */
export type EmbeddingInput = string | ImageEmbeddingChunk

/** Réponse HTTP minimale lue par le pilote d'embeddings. */
export interface HttpResponseLike {
  ok: boolean
  status: number
  json(): Promise<unknown>
}

/** `fetch` réduit à ce que le pilote d'embeddings utilise (remplaçable en test). */
export type HttpFetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }
) => Promise<HttpResponseLike>
