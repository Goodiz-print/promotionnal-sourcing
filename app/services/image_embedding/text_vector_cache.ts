import {
  IMAGE_TEXT_VECTOR_CACHE_SIZE,
  IMAGE_TEXT_VECTOR_CACHE_TTL_MS,
  type TextVectorCacheEntry,
} from '#shared/types/image_search'

/**
 * Cache en mémoire des vecteurs de texte qui affinent une photo, par (modèle,
 * texte normalisé) : la même frappe servie deux fois — pagination, facette,
 * rechargement, autre acheteur — ne coûte qu'un appel au fournisseur
 * d'embeddings. Singleton du conteneur (`providers/ai_provider.ts`), donc propre
 * à chaque instance de l'application. Durée de vie et taille bornées (les
 * entrées les plus anciennes sont évincées).
 */
export default class TextVectorCache {
  private entries = new Map<string, TextVectorCacheEntry>()

  constructor(
    private maxSize: number = IMAGE_TEXT_VECTOR_CACHE_SIZE,
    private ttlMs: number = IMAGE_TEXT_VECTOR_CACHE_TTL_MS
  ) {}

  get(key: string, now: number = Date.now()): number[] | undefined {
    const entry = this.entries.get(key)
    if (!entry) return undefined
    if (entry.expiresAt <= now) {
      this.entries.delete(key)
      return undefined
    }
    return entry.vector
  }

  set(key: string, vector: number[], now: number = Date.now()): void {
    // Réinsertion en fin de `Map` : l'ordre d'insertion sert d'ordre d'éviction.
    this.entries.delete(key)
    this.entries.set(key, { vector, expiresAt: now + this.ttlMs })
    if (this.entries.size <= this.maxSize) return
    const oldest = this.entries.keys().next().value
    if (oldest !== undefined) this.entries.delete(oldest)
  }

  clear(): void {
    this.entries.clear()
  }

  get size(): number {
    return this.entries.size
  }
}
