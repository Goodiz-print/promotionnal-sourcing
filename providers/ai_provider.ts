import type { ApplicationService } from '@adonisjs/core/types'
import Anthropic from '@anthropic-ai/sdk'
import aiConfig from '#config/ai'
import searchConfig from '#config/search'
import ImageEmbeddingProvider from '#services/image_embedding/image_embedding_provider'
import LocalImageEmbeddingProvider from '#services/image_embedding/local_image_embedding_provider'
import LocalImageEmbeddingRuntime from '#services/image_embedding/local_image_embedding_runtime'
import MistralImageEmbeddingProvider from '#services/image_embedding/mistral_image_embedding_provider'
import SiglipImageEmbeddingRuntime from '#services/image_embedding/siglip_image_embedding_runtime'
import NullImageEmbeddingProvider from '#services/image_embedding/null_image_embedding_provider'
import TextVectorCache from '#services/image_embedding/text_vector_cache'
import TranslationProvider from '#services/translation/translation_provider'
import MistralTranslationProvider from '#services/translation/mistral_translation_provider'
import ClaudeTranslationProvider from '#services/translation/claude_translation_provider'
import ImageDescriptionProvider from '#services/vision/image_description_provider'
import MistralImageDescriptionProvider from '#services/vision/mistral_image_description_provider'
import ClaudeImageDescriptionProvider from '#services/vision/claude_image_description_provider'
import SearchQueryInterpreter from '#services/search/query_interpreter/search_query_interpreter'
import MistralSearchQueryInterpreter from '#services/search/query_interpreter/mistral_search_query_interpreter'
import ClaudeSearchQueryInterpreter from '#services/search/query_interpreter/claude_search_query_interpreter'
import SearchInterpretationCache from '#services/search/search_interpretation_cache'
import type { LlmProvider } from '#shared/types/ai'
import type { ImageEmbeddingProviderName } from '#shared/types/image_search'

/** Driver de traduction de chaque fournisseur. */
export const TRANSLATION_DRIVERS = {
  mistral: MistralTranslationProvider,
  claude: ClaudeTranslationProvider,
} satisfies Record<LlmProvider, new (...args: never[]) => TranslationProvider>

/** Driver de description d'image de chaque fournisseur. */
export const IMAGE_DESCRIPTION_DRIVERS = {
  mistral: MistralImageDescriptionProvider,
  claude: ClaudeImageDescriptionProvider,
} satisfies Record<LlmProvider, new (...args: never[]) => ImageDescriptionProvider>

/** Driver d'embeddings d'image de chaque fournisseur (`IMAGE_EMBEDDING_PROVIDER`). */
export const IMAGE_EMBEDDING_DRIVERS = {
  local: LocalImageEmbeddingProvider,
  mistral: MistralImageEmbeddingProvider,
} satisfies Record<ImageEmbeddingProviderName, new (...args: never[]) => ImageEmbeddingProvider>

/** Driver d'interprétation des requêtes de recherche de chaque fournisseur. */
export const SEARCH_INTERPRETER_DRIVERS = {
  mistral: MistralSearchQueryInterpreter,
  claude: ClaudeSearchQueryInterpreter,
} satisfies Record<LlmProvider, new (...args: never[]) => SearchQueryInterpreter>

/**
 * Lie les abstractions `TranslationProvider` (#75), `ImageDescriptionProvider` et
 * `SearchQueryInterpreter`
 * au driver du fournisseur dont la clé d'API est présente (Claude d'abord, sinon
 * Mistral — ADR 0006). Les embeddings **de texte** ne passent pas par ici :
 * Meilisearch les calcule lui-même (embedder `rest`, cf. `config/search.ts` et
 * ADR 0002). Les embeddings **d'image**, eux, sont calculés par l'application
 * (`ImageEmbeddingProvider`, ADR 0007).
 */
export default class AiProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    // Client de l'API Anthropic, partagé par les drivers Claude et la sonde de santé.
    // Construit à la première résolution ; sans clé, c'est l'appel qui échoue.
    this.app.container.singleton(Anthropic, () => {
      return new Anthropic({ apiKey: aiConfig.claude.apiKey })
    })
    this.app.container.singleton(TranslationProvider, (resolver) => {
      return resolver.make(TRANSLATION_DRIVERS[aiConfig.provider])
    })
    // Recherche par image : un modèle vision décrit la photo en mots-clés.
    this.app.container.singleton(ImageDescriptionProvider, (resolver) => {
      return resolver.make(IMAGE_DESCRIPTION_DRIVERS[aiConfig.provider])
    })
    // Similarité visuelle (lot 3, ADR 0007) : vecteurs d'image calculés par
    // l'application. Éteinte par défaut (`IMAGE_EMBEDDING_ENABLED`) : fournisseur inerte.
    // Le modèle local n'est chargé qu'à la première demande de vecteur.
    this.app.container.singleton(LocalImageEmbeddingRuntime, (resolver) => {
      return resolver.make(SiglipImageEmbeddingRuntime)
    })
    this.app.container.singleton(ImageEmbeddingProvider, (resolver) => {
      const { enabled, provider } = searchConfig.imageEmbedder
      return resolver.make(enabled ? IMAGE_EMBEDDING_DRIVERS[provider] : NullImageEmbeddingProvider)
    })
    // Cache des vecteurs de texte qui affinent une photo : un seul par instance.
    this.app.container.singleton(TextVectorCache, () => new TextVectorCache())
    // Recherche en langage naturel : un modèle extrait les filtres de la phrase.
    this.app.container.singleton(SearchQueryInterpreter, (resolver) => {
      return resolver.make(SEARCH_INTERPRETER_DRIVERS[aiConfig.provider])
    })
    // Cache des interprétations : un seul par instance de l'application.
    this.app.container.singleton(SearchInterpretationCache, () => new SearchInterpretationCache())
  }
}
