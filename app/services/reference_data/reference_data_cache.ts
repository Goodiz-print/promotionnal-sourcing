import { isReferenceEntryFresh, isReferenceEntryReloadable } from '#shared/helpers/reference_data'
import {
  REFERENCE_DATA_CACHE_TTL_MS,
  type ReferenceDataCacheEntry,
  type ReferenceDataCacheOptions,
  type ReferenceDataKind,
} from '#shared/types/reference_data'

/**
 * Cache mémoire des données de référence (#338), par jeu de données. Singleton
 * du conteneur (`providers/reference_data_provider.ts`), donc **propre à chaque
 * process** : `invalidate` ne touche que l'instance qui sert l'écriture admin ;
 * les autres instances (web, worker) rechargent à l'expiration de leur entrée,
 * ce qui borne l'incohérence à la durée de vie (`REFERENCE_DATA_CACHE_TTL_MS`).
 *
 * Le cache garde la **promesse** du chargement : des lectures concurrentes d'une
 * entrée froide ne déclenchent qu'un chargement. Un chargement en échec n'est
 * pas gardé. Aucun modèle importé ici : le chargement est fourni par l'appelant
 * (`ReferenceDataService`).
 */
export default class ReferenceDataCache {
  private entries = new Map<ReferenceDataKind, ReferenceDataCacheEntry>()
  private ttlMs: number
  private now: () => number

  constructor(options: ReferenceDataCacheOptions = { ttlMs: REFERENCE_DATA_CACHE_TTL_MS }) {
    this.ttlMs = options.ttlMs
    this.now = options.now ?? Date.now
  }

  /**
   * Valeur du jeu `kind`, chargée par `loader` si l'entrée est absente ou
   * expirée. L'appelant garantit que `T` est toujours le même pour un `kind`.
   */
  remember<T>(kind: ReferenceDataKind, loader: () => Promise<T>): Promise<T> {
    const cached = this.entries.get(kind)
    if (isReferenceEntryFresh(cached, this.now())) return cached.value as Promise<T>

    const value = loader()
    if (this.ttlMs <= 0) return value

    const loadedAt = this.now()
    const entry = { value, loadedAt, expiresAt: loadedAt + this.ttlMs }
    this.entries.set(kind, entry)
    // Échec : l'entrée est retirée (si elle n'a pas déjà été remplacée), la
    // lecture suivante retente. L'erreur reste propagée par `value`.
    value.catch(() => {
      if (this.entries.get(kind) === entry) this.entries.delete(kind)
    })
    return value
  }

  /** Oublie les jeux donnés (tous si aucun) : la prochaine lecture recharge. */
  invalidate(...kinds: ReferenceDataKind[]): void {
    if (kinds.length === 0) {
      this.entries.clear()
      return
    }
    kinds.forEach((kind) => this.entries.delete(kind))
  }

  /**
   * Oublie le jeu `kind` seulement s'il est chargé depuis au moins `minAgeMs`
   * (ou absent) ; renvoie `true` si la prochaine lecture rechargera. Évite
   * qu'un identifiant introuvable ne relance le chargement à chaque requête.
   */
  invalidateIfOlderThan(kind: ReferenceDataKind, minAgeMs: number): boolean {
    if (!isReferenceEntryReloadable(this.entries.get(kind), this.now(), minAgeMs)) return false
    this.entries.delete(kind)
    return true
  }

  /** Jeux actuellement en cache (frais ou non) — diagnostic et tests. */
  has(kind: ReferenceDataKind): boolean {
    return isReferenceEntryFresh(this.entries.get(kind), this.now())
  }
}
