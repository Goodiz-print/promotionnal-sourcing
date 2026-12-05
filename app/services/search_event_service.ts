import logger from '@adonisjs/core/services/logger'
import RecordSearchEventJob from '#jobs/record_search_event_job'
import type User from '#models/user'
import type { ProductDirectoryFilters } from '#shared/types/product'
import type { SupplierDirectoryFilters } from '#shared/types/supplier'
import {
  SEARCH_EVENT_EXPANDED_FROM_KEY,
  SEARCH_EVENT_QUERY_MAX_LENGTH,
  type SearchEventFilters,
  type SearchEventMode,
  type SearchEventPayload,
} from '#shared/types/search_event'
import { searchSessionKey } from '#shared/helpers/search_events'

/**
 * Journal des recherches des clients (#171).
 *
 * `track` est appelé depuis les écrans de recherche : il met l'événement en
 * file et **n'échoue jamais** (une file indisponible ne doit pas faire tomber
 * une recherche). L'écriture en base est dans `SearchEventStore`, appelé par les
 * jobs : ce service importe le job, il ne peut donc pas être importé par lui.
 */
export default class SearchEventService {
  /** Normalise un terme saisi : minuscules, espaces compactés, longueur bornée. */
  normalizeQuery(search: string | null | undefined): string | null {
    const normalized = (search ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
    return normalized ? normalized.slice(0, SEARCH_EVENT_QUERY_MAX_LENGTH) : null
  }

  /**
   * Recherche du catalogue. Seule la première page compte (pagination et tri ne
   * sont pas de nouvelles recherches) et seulement si le visiteur a cherché ou
   * filtré quelque chose. `total` : nombre de résultats de la recherche.
   */
  async trackCatalogue(options: {
    filters: ProductDirectoryFilters
    page: number
    mode: SearchEventMode
    total: number
    user: User | null
    locale: string
    /** Recherche attachée à une photo (session de recherche par image valide). */
    fromImage?: boolean
    /** La photo a été cherchée par son vecteur : une recherche, même sans terme. */
    byVector?: boolean
    /** Identifiant de la session du visiteur ; seule son empreinte est conservée. */
    sessionId?: string | null
  }): Promise<void> {
    const { filters, page, mode, total, user, locale } = options
    const { search, categoryId, ...rest } = filters
    // Ni le jeton d'image ni la phrase d'origine d'une recherche élargie ne sont des filtres.
    const active = this.activeFilters({ ...rest, imageSearchId: null, expandedFrom: null })
    const query = this.normalizeQuery(search)
    // Une photo cherchée par son vecteur est une recherche, même sans terme.
    const searched = Boolean(query) || Boolean(options.byVector)
    const filtered = Boolean(categoryId) || Object.keys(active).length > 0
    if (page !== 1 || (!searched && !filtered)) return

    await this.track({
      source: options.fromImage && searched ? 'catalogue_image' : 'catalogue',
      query,
      filters: this.withTypedPhrase(active, filters),
      categoryId,
      mode: searched ? mode : 'browse',
      resultsCount: total,
      userId: user?.id ?? null,
      organizationId: user?.currentOrganizationId ?? null,
      locale,
      sessionKey: searchSessionKey(options.sessionId),
    })
  }

  /** Annuaire des fournisseurs : recherche par nom et/ou filtre pays, première page. */
  async trackSuppliers(options: {
    filters: SupplierDirectoryFilters
    page: number
    total: number
    user: User | null
    locale: string
  }): Promise<void> {
    const { filters, page, total, user, locale } = options
    const query = this.normalizeQuery(filters.search)
    if (page !== 1 || (!query && !filters.country)) return

    await this.track({
      source: 'suppliers',
      query,
      filters: filters.country ? { country: filters.country } : {},
      categoryId: null,
      mode: query ? 'keyword' : 'browse',
      resultsCount: total,
      userId: user?.id ?? null,
      organizationId: user?.currentOrganizationId ?? null,
      locale,
    })
  }

  /**
   * Sélecteur de produit d'une demande de devis (mots-clés). `results` : `null`
   * quand le moteur est indisponible.
   */
  async trackProductLookup(options: {
    search: string
    results: number | null
    user: User | null
    locale: string
  }): Promise<void> {
    const { search, results, user, locale } = options
    const query = this.normalizeQuery(search)
    if (!query) return

    await this.track({
      source: 'rfq_lookup',
      query,
      filters: {},
      categoryId: null,
      mode: results === null ? 'unavailable' : 'keyword',
      resultsCount: results ?? 0,
      userId: user?.id ?? null,
      organizationId: user?.currentOrganizationId ?? null,
      locale,
    })
  }

  async track(event: SearchEventPayload): Promise<void> {
    try {
      await RecordSearchEventJob.dispatch(event)
    } catch (error) {
      logger.warn({ err: error, source: event.source }, 'failed to queue search event')
    }
  }

  /** Ne garde que les filtres posés : tableaux non vides, booléens vrais, valeurs non nulles. */
  /**
   * Demande vague élargie à des produits : la phrase tapée par l'acheteur est
   * gardée à côté des filtres (`query` porte les produits cherchés à sa place).
   * Étape d'assemblage de l'événement, elle dépend de `normalizeQuery`.
   */
  private withTypedPhrase(
    active: SearchEventFilters,
    filters: Pick<ProductDirectoryFilters, 'search' | 'expandedFrom'>
  ): SearchEventFilters {
    const typed = filters.search ? this.normalizeQuery(filters.expandedFrom) : null
    return typed ? { ...active, [SEARCH_EVENT_EXPANDED_FROM_KEY]: typed } : active
  }

  private activeFilters(filters: object): SearchEventFilters {
    const active: SearchEventFilters = {}
    for (const [key, value] of Object.entries(filters)) {
      if (Array.isArray(value) ? value.length > 0 : value !== false && value !== null) {
        active[key] = value
      }
    }
    return active
  }
}
