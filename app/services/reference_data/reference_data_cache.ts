import logger from '@adonisjs/core/services/logger'
import { isReferenceEntryFresh, isReferenceEntryReloadable } from '#shared/helpers/reference_data'
import {
  REFERENCE_DATA_CACHE_TTL_MS,
  REFERENCE_DATA_KINDS,
  REFERENCE_DATA_VERSION_CHECK_MS,
  type ReferenceDataCacheEntry,
  type ReferenceDataCacheOptions,
  type ReferenceDataKind,
  type ReferenceDataVersionStore,
} from '#shared/types/reference_data'

/**
 * Cache mémoire des données de référence (#338), par jeu de données. Singleton
 * du conteneur (`providers/reference_data_provider.ts`), donc **propre à chaque
 * process**. Une invalidation est propagée aux autres process par des
 * compteurs de version en base (`ReferenceDataVersionStore`) : `invalidate`
 * oublie le jeu ici puis incrémente son compteur ; chaque process lit les
 * compteurs au plus toutes les `REFERENCE_DATA_VERSION_CHECK_MS` et oublie les
 * jeux dont la version a changé. L'expiration (`REFERENCE_DATA_CACHE_TTL_MS`)
 * reste le filet de sécurité si la lecture des compteurs échoue.
 *
 * Le cache garde la **promesse** du chargement : des lectures concurrentes d'une
 * entrée froide ne déclenchent qu'un chargement. Un chargement en échec n'est
 * pas gardé. Une invalidation retire aussi un chargement encore en cours : il
 * n'est plus servi aux lectures suivantes. Aucun modèle importé ici : le
 * chargement est fourni par l'appelant (`ReferenceDataService`).
 */
export default class ReferenceDataCache {
  private entries = new Map<ReferenceDataKind, ReferenceDataCacheEntry>()
  private versions = new Map<ReferenceDataKind, number>()
  private pendingBumps = new Set<Promise<void>>()
  private syncing: Promise<void> | undefined
  private lastSyncAt = Number.NEGATIVE_INFINITY
  private ttlMs: number
  private now: () => number
  private store: ReferenceDataVersionStore | undefined
  private versionCheckMs: number

  constructor(options: ReferenceDataCacheOptions = { ttlMs: REFERENCE_DATA_CACHE_TTL_MS }) {
    this.ttlMs = options.ttlMs
    this.now = options.now ?? Date.now
    this.store = options.store
    this.versionCheckMs = options.versionCheckMs ?? REFERENCE_DATA_VERSION_CHECK_MS
  }

  /**
   * Valeur du jeu `kind`, chargée par `loader` si l'entrée est absente ou
   * expirée. L'appelant garantit que `T` est toujours le même pour un `kind`.
   */
  async remember<T>(kind: ReferenceDataKind, loader: () => Promise<T>): Promise<T> {
    await this.syncVersions()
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

  /**
   * Oublie les jeux donnés (tous si aucun) ici, puis signale le changement aux
   * autres process. Sans attendre l'écriture du compteur : voir `flush`.
   */
  invalidate(...kinds: ReferenceDataKind[]): void {
    const targets = kinds.length === 0 ? REFERENCE_DATA_KINDS : kinds
    targets.forEach((kind) => this.entries.delete(kind))
    this.publish(targets)
  }

  /**
   * Oublie le jeu `kind` seulement s'il est chargé depuis au moins `minAgeMs`
   * (ou absent) ; renvoie `true` si la prochaine lecture rechargera. Évite
   * qu'un identifiant introuvable ne relance le chargement à chaque requête.
   * Local : n'incrémente pas le compteur (aucune donnée n'a changé).
   */
  invalidateIfOlderThan(kind: ReferenceDataKind, minAgeMs: number): boolean {
    if (!isReferenceEntryReloadable(this.entries.get(kind), this.now(), minAgeMs)) return false
    this.entries.delete(kind)
    return true
  }

  /**
   * Oublie tout l'état local (jeux, versions vues) **sans** incrémenter les
   * compteurs en base, et tient les compteurs pour fraîchement lus. Pour les
   * tests : la base vient d'être vidée, rien n'est à signaler aux autres
   * process, et une écriture hors transaction fuirait d'un test à l'autre.
   */
  reset(): void {
    this.entries.clear()
    this.versions.clear()
    this.syncing = undefined
    this.lastSyncAt = this.now()
  }

  /** Attend les écritures de compteurs en cours (tests, arrêt propre). */
  async flush(): Promise<void> {
    await Promise.all(this.pendingBumps)
  }

  /** Jeux actuellement en cache (frais ou non) — diagnostic et tests. */
  has(kind: ReferenceDataKind): boolean {
    return isReferenceEntryFresh(this.entries.get(kind), this.now())
  }

  /** Incrémente les compteurs ; une panne est loguée, l'expiration prend le relais ailleurs. */
  private publish(kinds: readonly ReferenceDataKind[]): void {
    if (!this.store) return
    const pending: Promise<void> = this.store
      .bump(kinds)
      .catch((error: unknown) => {
        logger.warn({ err: error, kinds }, 'reference data version bump failed')
      })
      .finally(() => this.pendingBumps.delete(pending))
    this.pendingBumps.add(pending)
  }

  /** Lit les compteurs si la dernière lecture est assez ancienne ; lectures concurrentes fusionnées. */
  private syncVersions(): Promise<void> {
    const { store } = this
    if (!store) return Promise.resolve()
    if (this.now() - this.lastSyncAt < this.versionCheckMs) return this.syncing ?? Promise.resolve()
    this.lastSyncAt = this.now()
    const sync: Promise<void> = this.readVersions(store).finally(() => {
      if (this.syncing === sync) this.syncing = undefined
    })
    this.syncing = sync
    return sync
  }

  private async readVersions(store: ReferenceDataVersionStore): Promise<void> {
    try {
      const current = await store.read()
      REFERENCE_DATA_KINDS.forEach((kind) => this.adoptVersion(kind, current.get(kind) ?? 0))
    } catch (error) {
      logger.warn({ err: error }, 'reference data versions unreadable, relying on expiry')
    }
  }

  /** Version vue pour `kind` : un changement depuis la lecture précédente vide le jeu. */
  private adoptVersion(kind: ReferenceDataKind, version: number): void {
    const previous = this.versions.get(kind)
    this.versions.set(kind, version)
    if (previous !== undefined && previous !== version) this.entries.delete(kind)
  }
}
