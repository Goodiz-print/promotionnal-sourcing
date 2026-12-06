import app from '@adonisjs/core/services/app'
import aiConfig from '#config/ai'
import SearchQueryInterpreter from '#services/search/query_interpreter/search_query_interpreter'
import SearchInterpretationCache from '#services/search/search_interpretation_cache'
import type { TranslationUsage } from '#shared/types/ai'
import type { SearchInterpretationRequest } from '#shared/types/search_interpretation'
import type { Group } from '@japa/runner/core'

/** Réponse brute du modèle, telle qu'un test la décide à partir de la demande. */
type Responder = (request: SearchInterpretationRequest) => unknown

/**
 * Faux modèle d'interprétation : répond ce qu'on lui dit et mémorise les appels,
 * sans aucun appel réseau. `delayMs` simule un fournisseur lent (délai dépassé).
 */
export class FakeSearchQueryInterpreter extends SearchQueryInterpreter {
  readonly model = 'fake-interpreter'
  /** Réponse brute de `interpret` (ou fonction de la demande) ; `Error` pour un échec. */
  response: unknown | Responder | Error = {}
  delayMs = 0
  calls: SearchInterpretationRequest[] = []

  async interpret(
    request: SearchInterpretationRequest,
    usage?: TranslationUsage
  ): Promise<unknown> {
    this.calls.push(request)
    if (this.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.delayMs))
    if (this.response instanceof Error) throw this.response
    if (usage) Object.assign(usage, { promptTokens: 120, completionTokens: 30 })
    return typeof this.response === 'function'
      ? (this.response as Responder)(request)
      : this.response
  }
}

/** Réponse brute complète du modèle : aucun filtre, sauf ceux de `overrides`. */
export function rawInterpretation(overrides: Record<string, unknown> = {}) {
  return {
    term: '',
    categoryId: null,
    priceMax: null,
    moqMax: null,
    leadTimeMaxDays: null,
    originZones: [],
    materialIds: [],
    colorIds: [],
    certificationIds: [],
    markingTechniqueIds: [],
    ecoOnly: false,
    suggestedTerms: [],
    ...overrides,
  }
}

/**
 * Remplace `SearchQueryInterpreter` dans le conteneur le temps de chaque test du
 * groupe, active l'interprétation (fonction + clé du fournisseur actif) et repart d'un cache
 * vide ; l'état d'origine de la configuration est restauré ensuite.
 */
export function useFakeInterpreter(group: Group): {
  readonly interpreter: FakeSearchQueryInterpreter
  readonly cache: SearchInterpretationCache
} {
  const state = {
    interpreter: new FakeSearchQueryInterpreter(),
    cache: new SearchInterpretationCache(),
  }

  group.each.setup(() => {
    const previous = {
      enabled: aiConfig.search.enabled,
      timeoutMs: aiConfig.search.timeoutMs,
      provider: aiConfig.provider,
      apiKey: aiConfig[aiConfig.provider].apiKey,
    }
    state.interpreter = new FakeSearchQueryInterpreter()
    state.cache = new SearchInterpretationCache()
    aiConfig.search.enabled = true
    aiConfig[aiConfig.provider].apiKey = 'test-key'
    app.container.swap(SearchQueryInterpreter, () => state.interpreter)
    app.container.swap(SearchInterpretationCache, () => state.cache)
    return () => {
      aiConfig.search.enabled = previous.enabled
      aiConfig.search.timeoutMs = previous.timeoutMs
      aiConfig[previous.provider].apiKey = previous.apiKey
      app.container.restore(SearchQueryInterpreter)
      app.container.restore(SearchInterpretationCache)
    }
  })

  return {
    get interpreter() {
      return state.interpreter
    },
    get cache() {
      return state.cache
    },
  }
}
