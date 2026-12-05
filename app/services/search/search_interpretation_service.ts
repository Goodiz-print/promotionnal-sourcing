import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import limiter from '@adonisjs/limiter/services/main'
import aiConfig from '#config/ai'
import AiCallService from '#services/ai_call_service'
import SearchQueryInterpreter from '#services/search/query_interpreter/search_query_interpreter'
import { isSearchInterpretationAvailable } from '#services/search/query_interpreter/search_interpretation_availability'
import SearchInterpretationCache from '#services/search/search_interpretation_cache'
import SearchReferenceService from '#services/search/search_reference_service'
import { withTimeout } from '#shared/helpers/async'
import {
  applyInterpretation,
  interpretationCacheKey,
  sanitizeInterpretation,
  shouldInterpretQuery,
} from '#shared/helpers/search_interpretation'
import type { AiCallStatus, TranslationUsage } from '#shared/types/ai'
import type { ProductDirectoryFilters } from '#shared/types/product'
import {
  SEARCH_INTERPRETATION_RATE,
  type SearchInterpretation,
  type SearchInterpreterCall,
  type SearchInterpreterCallOutcome,
} from '#shared/types/search_interpretation'

/**
 * Interprétation d'une requête de recherche en langage naturel (lot 2) : à la
 * **validation** de la barre (jamais pendant la frappe), un modèle de langage
 * extrait d'une phrase les filtres qu'elle exprime.
 *
 * La recherche ne dépend jamais de l'IA : fonction coupée, phrase trop courte,
 * débit du visiteur dépassé, délai dépassé (3 s), erreur ou réponse inexploitable →
 * `null`, et la recherche
 * simple est servie. Une interprétation réussie est mise en cache par (requête
 * normalisée, langue) ; chaque appel au fournisseur est tracé dans `ai_calls`.
 */
@inject()
export default class SearchInterpretationService {
  constructor(
    private interpreter: SearchQueryInterpreter,
    private reference: SearchReferenceService,
    private cache: SearchInterpretationCache,
    private aiCalls: AiCallService
  ) {}

  get enabled(): boolean {
    return isSearchInterpretationAvailable()
  }

  /**
   * Interprétation de `query`, ou `null` si elle n'est pas tentée ou n'aboutit
   * pas. `visitor` (`interpretationVisitorKey`) borne les appels au modèle : la
   * route est publique et chaque appel est payant.
   */
  async interpret(
    query: string | null,
    locale: string,
    visitor: string
  ): Promise<SearchInterpretation | null> {
    if (!this.enabled || !query || !shouldInterpretQuery(query)) return null

    const key = interpretationCacheKey(query, locale)
    const cached = this.cache.get(key)
    if (cached) return cached

    const interpretation = await this.throttled(visitor, () => this.callInterpreter(query, locale))
    if (interpretation) this.cache.set(key, interpretation)
    return interpretation
  }

  /**
   * Lance `call` si le débit du visiteur le permet. Débit dépassé, ou limiteur en
   * panne (son magasin est en base) : `null`, la recherche simple est servie — on
   * n'appelle pas un modèle payant sans pouvoir compter les appels.
   */
  private async throttled(
    visitor: string,
    call: () => Promise<SearchInterpretation | null>
  ): Promise<SearchInterpretation | null> {
    try {
      const result = await limiter.use(SEARCH_INTERPRETATION_RATE).attempt(visitor, call)
      return result ?? null
    } catch (error) {
      logger.warn({ err: error }, 'search interpretation rate limiter failed, serving plain search')
      return null
    }
  }

  /**
   * Filtres du catalogue une fois la requête interprétée : terme résiduel et
   * filtres extraits ajoutés à ceux de l'URL. Sans interprétation, les filtres
   * sont rendus tels quels.
   */
  async apply(
    filters: ProductDirectoryFilters,
    locale: string,
    visitor: string
  ): Promise<ProductDirectoryFilters> {
    return applyInterpretation(filters, await this.interpret(filters.search, locale, visitor))
  }

  /**
   * Appelle le fournisseur dans le délai imparti et journalise l'appel. Ne lève
   * jamais : tout échec vaut « pas d'interprétation ».
   */
  private async callInterpreter(
    query: string,
    locale: string
  ): Promise<SearchInterpretation | null> {
    const usage: TranslationUsage = { promptTokens: 0, completionTokens: 0 }
    const startedAt = Date.now()
    const controller = new AbortController()
    const record = (status: AiCallStatus, error: string | null) =>
      this.recordCall({ locale, usage, durationMs: Date.now() - startedAt, status, error })

    try {
      const interpretation = await withTimeout(
        this.request(query, locale, { usage, signal: controller.signal }),
        aiConfig.search.timeoutMs,
        () => controller.abort()
      )
      await record(interpretation ? 'success' : 'failed', interpretation ? null : 'invalid shape')
      return interpretation
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error'
      logger.warn({ err: error }, 'search query interpretation failed, serving plain search')
      await record('failed', message)
      return null
    }
  }

  private async request(
    query: string,
    locale: string,
    call: SearchInterpreterCall
  ): Promise<SearchInterpretation | null> {
    const vocabulary = await this.reference.vocabulary(locale)
    const raw = await this.interpreter.interpret(
      { query, locale, vocabulary, signal: call.signal },
      call.usage
    )
    return sanitizeInterpretation(raw, vocabulary)
  }

  /** Trace l'appel dans `ai_calls` — jamais le contenu de la requête de l'acheteur. */
  private recordCall(call: SearchInterpreterCallOutcome): Promise<void> {
    return this.aiCalls.record({
      service: 'search_interpretation',
      model: this.interpreter.model,
      entity: null,
      entityId: null,
      sourceLocale: call.locale,
      targetLocales: [],
      usage: call.usage,
      durationMs: call.durationMs,
      status: call.status,
      error: call.error,
    })
  }
}
