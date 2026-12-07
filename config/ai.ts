import env from '#start/env'
import { resolveLlmProvider } from '#shared/helpers/llm'
import { resolveTranslationEnabled } from '#shared/helpers/translation_activation'
import type { LlmApiKeys, LlmModels, LlmProvider } from '#shared/types/ai'
import { SEARCH_INTERPRETATION_TIMEOUT_MS } from '#shared/types/search_interpretation'

const apiKeys: LlmApiKeys = {
  claude: env.get('ANTHROPIC_API_KEY'),
  mistral: env.get('MISTRAL_API_KEY'),
}

/**
 * Fournisseur du modèle de langage (traduction + description d'image) : ce sont
 * les clés d'API présentes qui le désignent, Claude en premier, Mistral sinon
 * (ADR 0006). Un seul choix pour les deux fonctions. Les embeddings n'en dépendent
 * pas : voir `config/search.ts` (`AI_PROVIDER`) et l'ADR 0002 — Claude n'a pas
 * d'API d'embeddings.
 */
const provider: LlmProvider = resolveLlmProvider(apiKeys)

const MODELS: Record<LlmProvider, LlmModels> = {
  mistral: {
    translation: env.get('MISTRAL_TRANSLATION_MODEL', 'mistral-small-latest'),
    vision: env.get('MISTRAL_VISION_MODEL', 'pixtral-12b-latest'),
    // Quelques mots-clés et identifiants de filtres : réponse courte.
    visionMaxTokens: 300,
    search: env.get('MISTRAL_SEARCH_MODEL', 'mistral-small-latest'),
    searchMaxTokens: 400,
  },
  claude: {
    translation: env.get('CLAUDE_TRANSLATION_MODEL', 'claude-haiku-5-5'),
    vision: env.get('CLAUDE_VISION_MODEL', 'claude-haiku-5-5'),
    // La réflexion du modèle compte dans le plafond : il faut de la marge au-delà
    // des quelques mots-clés, sinon la réponse est coupée avant le texte.
    visionMaxTokens: 2000,
    // Modèle rapide : l'acheteur attend sa recherche (délai de 3 s). Même marge
    // pour la réflexion que la vision.
    search: env.get('CLAUDE_SEARCH_MODEL', 'claude-haiku-5-5'),
    searchMaxTokens: 2000,
  },
}

/**
 * Configuration IA : traduction automatique et recherche par image. Les
 * embeddings ne sont plus calculés par l'application : Meilisearch les calcule
 * lui-même, voir `config/search.ts` (`embedder`) et l'ADR 0002.
 */
const aiConfig = {
  provider,

  mistral: {
    apiKey: apiKeys.mistral,
  },

  claude: {
    apiKey: apiKeys.claude,
  },

  /**
   * Traduction automatique. `model` (celui du fournisseur actif) et
   * `promptVersion` entrent dans la clé d'idempotence : changer de fournisseur ou
   * de modèle, ou bumper la version du prompt, force la retraduction.
   */
  translation: {
    // Active par défaut, sauf en test (CI) : `resolveTranslationEnabled`.
    enabled: resolveTranslationEnabled(env.get('AI_TRANSLATION_ENABLED'), env.get('NODE_ENV')),
    model: MODELS[provider].translation,
    promptVersion: 1,
    // Plafond de sortie d'un appel : les 31 langues cibles d'une fiche tiennent dans
    // un seul appel (#97). Une réponse tronquée est rejetée.
    maxTokens: 30_000,
  },

  /**
   * Tarif par million de tokens du modèle de traduction actif, pour estimer le coût
   * affiché dans le back-office (#177). Il ne s'applique qu'aux appels faits avec ce
   * modèle : après un changement de fournisseur, les anciens appels ne sont pas chiffrés. Aucun tarif par défaut : ils changent, et un
   * coût inventé induirait en erreur. Sans tarif, seuls les tokens sont affichés.
   */
  pricing: {
    inputPerMillion: env.get('AI_PRICE_INPUT_PER_MILLION'),
    outputPerMillion: env.get('AI_PRICE_OUTPUT_PER_MILLION'),
    currency: env.get('AI_PRICE_CURRENCY', 'EUR'),
  },

  /**
   * Recherche par image : un modèle vision décrit la photo en mots-clés, puis la
   * recherche hybride du catalogue prend le relais. Désactivée par défaut ; sans
   * clé du fournisseur actif elle reste indisponible.
   */
  vision: {
    enabled: env.get('AI_VISION_ENABLED', false),
    model: MODELS[provider].vision,
    maxTokens: MODELS[provider].visionMaxTokens,
    // Appel fait pendant une requête HTTP : un fournisseur muet ne doit pas la figer.
    // Appliqué par le driver Claude (délai court, aucun réessai).
    timeoutMs: 20_000,
  },

  /**
   * Interprétation des requêtes de recherche en langage naturel (lot 2) : à la
   * validation de la barre, le modèle extrait des filtres (prix, MOQ, délai,
   * provenance, catégorie…) de la phrase. Désactivée par défaut ; sans clé du
   * fournisseur actif elle reste indisponible. Passé `timeoutMs`, la recherche
   * simple prend le relais.
   */
  search: {
    enabled: env.get('AI_SEARCH_INTERPRETATION_ENABLED', false),
    model: MODELS[provider].search,
    maxTokens: MODELS[provider].searchMaxTokens,
    timeoutMs: SEARCH_INTERPRETATION_TIMEOUT_MS,
  },
}

export default aiConfig
