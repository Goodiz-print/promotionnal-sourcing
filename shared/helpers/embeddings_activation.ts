import {
  DEFAULT_IMAGE_EMBEDDING_PROVIDER,
  IMAGE_EMBEDDING_PROVIDERS,
  type ImageEmbeddingProviderName,
} from '../types/image_search.js'
import {
  DEFAULT_HUGGINGFACE_MODEL,
  HUGGINGFACE_SCORE_DISTRIBUTION,
  type ScoreDistribution,
} from '#shared/types/search'

/** Entrées de la décision d'activer ou non la vectorisation. */
export interface EmbeddingsActivationInput {
  /** `AI_PROVIDER` (`mistral`, `openai-compatible`). */
  provider: string
  /** `AI_EMBEDDINGS_ENABLED` : `undefined` quand la variable n'est pas définie. */
  requested: boolean | undefined
  /** Le provider dispose-t-il des identifiants de son API ? */
  configured: boolean
  nodeEnv: 'development' | 'production' | 'test'
}

/**
 * La vectorisation est-elle active ? (`config/ai.ts`)
 *
 * - variable explicite `false` : coupée, même avec une clé ;
 * - variable explicite `true` : active — et **erreur** si le provider n'est pas
 *   configuré (échec au démarrage plutôt qu'une recherche sémantique qui échoue
 *   en silence) ;
 * - variable absente : active dès que le provider est configuré, sauf en
 *   `NODE_ENV=test` où la suite ne dépend jamais d'un réseau.
 */
export function resolveEmbeddingsEnabled(input: EmbeddingsActivationInput): boolean {
  const { provider, requested, configured, nodeEnv } = input

  if (requested === true && !configured) {
    throw new Error(
      `AI_EMBEDDINGS_ENABLED=true mais le provider « ${provider} » n'est pas configuré ` +
        `(${provider === 'mistral' ? 'MISTRAL_API_KEY' : 'AI_API_KEY ou AI_BASE_URL'} manquant)`
    )
  }
  if (requested !== undefined) return requested
  return nodeEnv !== 'test' && configured
}

/** Entrées du choix de la distribution des scores sémantiques. */
export interface ScoreDistributionInput {
  provider: string
  /** Modèle d'embeddings effectivement configuré. */
  model: string
  /** `SEARCH_EMBEDDER_SCORE_MEAN` / `SEARCH_EMBEDDER_SCORE_SIGMA`, si définies. */
  mean: number | undefined
  sigma: number | undefined
}

/**
 * Distribution des scores sémantiques à déclarer à Meilisearch :
 *
 * - les deux variables définies (sigma strictement positif) : la mesure de
 *   l'exploitant, quel que soit le modèle ;
 * - sinon, celle mesurée pour le modèle `huggingface` par défaut, et pour lui
 *   seul (`HF_EMBED_MODEL` peut en désigner un autre) ;
 * - sinon `null` : un autre modèle a une autre distribution, à mesurer par
 *   `node ace search:evaluate` avant de la déclarer.
 */
export function resolveScoreDistribution(input: ScoreDistributionInput): ScoreDistribution | null {
  const { provider, model, mean, sigma } = input
  if (mean !== undefined && sigma !== undefined && sigma > 0) return { mean, sigma }
  const isMeasuredModel = provider === 'huggingface' && model === DEFAULT_HUGGINGFACE_MODEL
  return isMeasuredModel ? HUGGINGFACE_SCORE_DISTRIBUTION : null
}

/**
 * Les variables de distribution sont-elles renseignées de façon inutilisable
 * (une seule des deux, ou un sigma nul ou négatif) ? Elles sont alors ignorées
 * par `resolveScoreDistribution` : l'exploitant doit en être averti.
 */
export function isScoreDistributionMisconfigured(
  input: Pick<ScoreDistributionInput, 'mean' | 'sigma'>
): boolean {
  const { mean, sigma } = input
  if (mean === undefined && sigma === undefined) return false
  return mean === undefined || sigma === undefined || sigma <= 0
}

/** Entrées de l'activation des embeddings d'image (lot 3, ADR 0007). */
export interface ImageEmbeddingActivationInput {
  /** `IMAGE_EMBEDDING_ENABLED`, si définie. */
  requested: boolean | undefined
  /** Fournisseur (`IMAGE_EMBEDDING_PROVIDER`) ; `local` n'exige ni modèle ni clé. */
  provider: ImageEmbeddingProviderName
  /** Identifiant du modèle (`MISTRAL_IMAGE_EMBED_MODEL`). */
  model: string | undefined
  apiKey: string | undefined
}

/**
 * Les embeddings d'image sont-ils actifs ? **Éteints par défaut** : il faut les
 * demander (`IMAGE_EMBEDDING_ENABLED=true`). Avec le fournisseur `mistral`,
 * demandés sans modèle ou sans clé, on échoue au démarrage plutôt que de laisser
 * croire que la similarité tourne.
 */
export function resolveImageEmbeddingEnabled(input: ImageEmbeddingActivationInput): boolean {
  if (input.requested !== true) return false
  // Modèle ouvert exécuté dans l'application : rien à fournir.
  if (input.provider === 'local') return true

  const missing = [
    input.model ? null : 'MISTRAL_IMAGE_EMBED_MODEL',
    input.apiKey ? null : 'MISTRAL_API_KEY',
  ].filter((name) => name !== null)
  if (missing.length > 0) {
    throw new Error(`IMAGE_EMBEDDING_ENABLED=true mais ${missing.join(' et ')} manquant`)
  }
  return true
}

/**
 * Fournisseur d'embeddings d'image demandé (`IMAGE_EMBEDDING_PROVIDER`) : `local`
 * par défaut. Une valeur inconnue échoue au démarrage plutôt que de retomber en
 * silence sur un autre fournisseur que celui que l'exploitant croit utiliser.
 */
export function resolveImageEmbeddingProvider(raw: string | undefined): ImageEmbeddingProviderName {
  if (!raw) return DEFAULT_IMAGE_EMBEDDING_PROVIDER
  const provider = IMAGE_EMBEDDING_PROVIDERS.find((name) => name === raw)
  if (!provider) {
    throw new Error(
      `IMAGE_EMBEDDING_PROVIDER=${raw} inconnu (attendu : ${IMAGE_EMBEDDING_PROVIDERS.join(', ')})`
    )
  }
  return provider
}
