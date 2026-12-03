import {
  SEARCH_INTERPRETATION_CACHE_SIZE,
  SEARCH_INTERPRETATION_CACHE_TTL_MS,
  type SearchInterpretation,
} from '#shared/types/search_interpretation'

interface CacheEntry {
  value: SearchInterpretation
  expiresAt: number
}

/**
 * Cache en mémoire des interprétations, par (requête normalisée, langue) : la
 * même phrase validée deux fois — rechargement, retour arrière, autre acheteur —
 * ne coûte qu'un appel IA. Singleton du conteneur (`providers/ai_provider.ts`),
 * donc propre à chaque instance de l'application : un cache manqué ne coûte qu'un
 * appel de plus. Durée de vie bornée (le référentiel évolue) et taille bornée
 * (les entrées les plus anciennes sont évincées).
 */
export default class SearchInterpretationCache {
  private entries = new Map<string, CacheEntry>()

  constructor(
    private maxSize: number = SEARCH_INTERPRETATION_CACHE_SIZE,
    private ttlMs: number = SEARCH_INTERPRETATION_CACHE_TTL_MS
  ) {}

  get(key: string, now: number = Date.now()): SearchInterpretation | undefined {
    const entry = this.entries.get(key)
    if (!entry) return undefined
    if (entry.expiresAt <= now) {
      this.entries.delete(key)
      return undefined
    }
    return entry.value
  }

  set(key: string, value: SearchInterpretation, now: number = Date.now()): void {
    // Réinsertion en fin de `Map` : l'ordre d'insertion sert d'ordre d'éviction.
    this.entries.delete(key)
    this.entries.set(key, { value, expiresAt: now + this.ttlMs })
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
