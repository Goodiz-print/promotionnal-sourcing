import type { ImageEmbeddingChunk } from '../types/image_embedding.js'
import type { ImageEmbeddingSyncResult } from '../types/image_search.js'
import { isVector } from './vectors.js'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Entrée image de l'API d'embeddings : l'image en URL `data:` (base64). */
export function imageEmbeddingInput(image: Buffer, mimeType: string): ImageEmbeddingChunk {
  return { type: 'image_url', image_url: `data:${mimeType};base64,${image.toString('base64')}` }
}

/**
 * Premier vecteur d'une réponse au format OpenAI `/embeddings`
 * (`{ data: [{ embedding: [...] }] }`), ou `null` si la réponse n'a pas cette
 * forme ou si le vecteur n'a pas la dimension attendue.
 */
export function embeddingFromResponse(body: unknown, dimensions: number): number[] | null {
  const data = isRecord(body) ? body.data : undefined
  const first: unknown = Array.isArray(data) ? data[0] : undefined
  const embedding = isRecord(first) ? first.embedding : undefined
  return isVector(embedding, dimensions) ? embedding : null
}

/** Vecteurs d'image regroupés par produit, dans l'ordre des lignes. */
export function groupVectorsByProduct(
  rows: ReadonlyArray<{ productId: number; embedding: number[] }>
): Map<number, number[][]> {
  const grouped = Map.groupBy(rows, (row) => row.productId)
  return new Map(
    [...grouped].map(([productId, group]) => [productId, group.map((row) => row.embedding)])
  )
}

/** Somme de deux bilans de vectorisation. */
export function addSyncResults(
  a: ImageEmbeddingSyncResult,
  b: ImageEmbeddingSyncResult
): ImageEmbeddingSyncResult {
  return {
    embedded: a.embedded + b.embedded,
    removed: a.removed + b.removed,
    unchanged: a.unchanged + b.unchanged,
    failed: a.failed + b.failed,
  }
}

/** Bilan vide d'une vectorisation. */
export const NO_EMBEDDING_SYNC: ImageEmbeddingSyncResult = {
  embedded: 0,
  removed: 0,
  unchanged: 0,
  failed: 0,
}

/** Clé de cache du vecteur d'un texte : modèle, et texte normalisé (casse, espaces). */
export function textVectorCacheKey(model: string, text: string): string {
  return `${model}:${text.trim().replace(/\s+/g, ' ').toLowerCase()}`
}

/** Une image de ce nombre de pixels dépasse-t-elle `maxPixels` ? Un compte invalide est refusé. */
export function exceedsPixelLimit(pixels: number, maxPixels: number): boolean {
  return !Number.isFinite(pixels) || pixels <= 0 || pixels > maxPixels
}

/**
 * Texte d'une requête préparé pour le modèle local : espaces resserrés et
 * minuscules. SigLIP est entraîné sur du texte en minuscules ; mesuré, « ein
 * Tiger » ou « Katzen » ne retrouvent leur photo qu'une fois mis en minuscules.
 */
export function localImageQueryText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase()
}
