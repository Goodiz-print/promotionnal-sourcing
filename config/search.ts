import env from '#start/env'
import {
  isScoreDistributionMisconfigured,
  resolveEmbeddingsEnabled,
  resolveImageEmbeddingEnabled,
  resolveImageEmbeddingProvider,
  resolveScoreDistribution,
} from '#shared/helpers/embeddings_activation'
import {
  DEFAULT_IMAGE_EMBEDDING_CACHE_DIR,
  DEFAULT_IMAGE_TEXT_WEIGHT,
  DEFAULT_LOCAL_IMAGE_EMBED_MODEL,
  DEFAULT_LOCAL_IMAGE_EMBED_REVISION,
  IMAGE_EMBEDDING_DIMENSIONS,
  LOCAL_IMAGE_EMBEDDING_DIMENSIONS,
  type ImageEmbedderConfig,
} from '#shared/types/image_search'
import {
  DEFAULT_EMBEDDER_PROVIDER,
  DEFAULT_HUGGINGFACE_MODEL,
  EMBEDDER_PROVIDERS,
  DEFAULT_RANKING_SCORE_THRESHOLD,
  SEARCH_EMBEDDING_DIMENSIONS,
  type EmbedderProvider,
} from '#shared/types/search'

/**
 * Configuration de la recherche (#112). PostgreSQL reste la source de vérité ;
 * Meilisearch est un index de lecture alimenté par la queue.
 *
 * **Désactivé sans `MEILISEARCH_HOST`** (dev, test, CI) : l'indexation devient un
 * no-op et aucune connexion n'est tentée.
 *
 * `index` est préfixé par l'environnement : un Meilisearch partagé entre
 * `development` et `staging` ne mélange pas leurs fiches.
 */
const MISTRAL_EMBEDDINGS_URL = 'https://api.mistral.ai/v1/embeddings'

function resolveProvider(): EmbedderProvider {
  const value = env.get('AI_PROVIDER', DEFAULT_EMBEDDER_PROVIDER)
  if (!(EMBEDDER_PROVIDERS as readonly string[]).includes(value)) {
    throw new Error(
      `AI_PROVIDER="${value}" inconnu : valeurs possibles ${EMBEDDER_PROVIDERS.join(', ')}`
    )
  }
  return value as EmbedderProvider
}

const provider = resolveProvider()

/** Le provider d'embeddings choisi dispose-t-il de ce qu'il lui faut ? */
function embedderConfigured(): boolean {
  // Le modèle tourne dans Meilisearch : rien à configurer.
  if (provider === 'huggingface') return true
  if (provider === 'mistral') return Boolean(env.get('MISTRAL_API_KEY'))
  // Un endpoint compatible OpenAI local (Ollama, vLLM…) n'a pas de clé : l'URL suffit.
  return Boolean(env.get('AI_API_KEY') || env.get('AI_BASE_URL'))
}

function embedderUrl(): string {
  if (provider === 'mistral') return MISTRAL_EMBEDDINGS_URL
  if (provider === 'openai-compatible') {
    return `${env.get('AI_BASE_URL', 'https://api.openai.com/v1')}/embeddings`
  }
  return ''
}

function embedderModel(): string {
  if (provider === 'huggingface') return env.get('HF_EMBED_MODEL', DEFAULT_HUGGINGFACE_MODEL)
  if (provider === 'mistral') return env.get('MISTRAL_EMBED_MODEL', 'mistral-embed')
  return env.get('AI_EMBED_MODEL', 'text-embedding-3-small')
}

/**
 * Embeddings d'image (lot 3, ADR 0007) : **calculés par l'application** (photos
 * du catalogue à l'indexation, photo de l'acheteur à la recherche) et fournis à
 * Meilisearch par un second embedder en source `userProvided`. Éteints par
 * défaut : sans eux, la recherche par image retombe sur les mots-clés de la
 * description. Fournisseur `local` par défaut : un modèle ouvert exécuté dans
 * l'application, sans clé. Avec `mistral`, `url` permet de viser un déploiement
 * privé du modèle (poids ouverts servis derrière une API compatible).
 */
const imageProvider = resolveImageEmbeddingProvider(env.get('IMAGE_EMBEDDING_PROVIDER'))
const imageModel =
  imageProvider === 'local'
    ? env.get('LOCAL_IMAGE_EMBED_MODEL', DEFAULT_LOCAL_IMAGE_EMBED_MODEL)
    : env.get('MISTRAL_IMAGE_EMBED_MODEL', '')

const imageEmbedder: ImageEmbedderConfig = {
  enabled: resolveImageEmbeddingEnabled({
    requested: env.get('IMAGE_EMBEDDING_ENABLED'),
    provider: imageProvider,
    model: imageModel,
    apiKey: env.get('MISTRAL_API_KEY'),
  }),
  provider: imageProvider,
  model: imageModel,
  revision: env.get('LOCAL_IMAGE_EMBED_REVISION', DEFAULT_LOCAL_IMAGE_EMBED_REVISION),
  cacheDir: env.get('IMAGE_EMBEDDING_CACHE_DIR', DEFAULT_IMAGE_EMBEDDING_CACHE_DIR),
  url: env.get('MISTRAL_IMAGE_EMBED_URL', MISTRAL_EMBEDDINGS_URL),
  apiKey: env.get('MISTRAL_API_KEY'),
  dimensions:
    imageProvider === 'local' ? LOCAL_IMAGE_EMBEDDING_DIMENSIONS : IMAGE_EMBEDDING_DIMENSIONS,
  // Appel fait pendant la requête HTTP de l'acheteur : délai court.
  timeoutMs: 15_000,
  // Affinage par texte, à chaque page du catalogue : délai bien plus court.
  textTimeoutMs: 3_000,
  textWeight: env.get('SEARCH_IMAGE_TEXT_WEIGHT', DEFAULT_IMAGE_TEXT_WEIGHT),
  // Pas de seuil tant que la distribution des scores n'est pas mesurée
  // (`node ace search:evaluate` affiche les scores des requêtes image).
  scoreThreshold: env.get('SEARCH_IMAGE_SCORE_THRESHOLD', 0),
  distribution: resolveScoreDistribution({
    provider: 'image',
    model: imageModel,
    mean: env.get('IMAGE_EMBEDDING_SCORE_MEAN'),
    sigma: env.get('IMAGE_EMBEDDING_SCORE_SIGMA'),
  }),
}

const searchConfig = {
  host: env.get('MEILISEARCH_HOST'),
  apiKey: env.get('MEILISEARCH_API_KEY'),
  enabled: Boolean(env.get('MEILISEARCH_HOST')),
  index: `products_${env.get('NODE_ENV')}`,
  /**
   * Index du back-office (#340) : tous les produits, y compris non publiés,
   * cherchés par mots-clés seuls (pas d'embedder). Séparé de l'index public
   * pour qu'aucun produit non publié ne puisse jamais remonter au catalogue.
   */
  adminIndex: `admin_products_${env.get('NODE_ENV')}`,
  /** Variables de distribution incomplètes ou invalides : ignorées, avec un avertissement au démarrage. */
  scoreDistributionMisconfigured: isScoreDistributionMisconfigured({
    mean: env.get('SEARCH_EMBEDDER_SCORE_MEAN'),
    sigma: env.get('SEARCH_EMBEDDER_SCORE_SIGMA'),
  }),
  /** Taille des lots de documents envoyés à Meilisearch. */
  batchSize: 500,
  /**
   * Délai maximal d'attente d'une tâche Meilisearch (ms). Large : quand
   * l'embedder est actif, Meilisearch calcule les vecteurs pendant l'indexation
   * d'un lot (et télécharge d'abord le modèle `huggingface` la première fois).
   */
  taskTimeoutMs: 600_000,
  /**
   * Poids du sémantique dans la recherche hybride (0 = mots-clés, 1 = vecteurs).
   * Point de départ de l'ADR 0002 ; à régler par `node ace search:evaluate`.
   */
  semanticRatio: env.get('SEARCH_SEMANTIC_RATIO', 0.5),
  /**
   * Score de pertinence minimal d'un résultat (0 à 1) : en dessous, il est écarté
   * au lieu de compléter la liste avec des voisins sémantiques éloignés. 0 coupe
   * le seuil. À régler par `node ace search:evaluate`.
   */
  rankingScoreThreshold: env.get('SEARCH_RANKING_SCORE_THRESHOLD', DEFAULT_RANKING_SCORE_THRESHOLD),
  /**
   * Plancher de pertinence de la section « Produits proches » (zéro ou peu de
   * résultats) : la même requête, sans le seuil ci-dessus. À 0, les plus proches
   * sont montrés quels que soient leurs scores — acceptable parce que la section
   * est bornée à quelques produits et annoncée comme approximative. Les scores
   * sémantiques étant recalés autour de 0,5 (`distribution` de l'embedder), un
   * plancher se choisit avec `node ace search:evaluate`.
   */
  nearbyScoreThreshold: env.get('SEARCH_NEARBY_SCORE_THRESHOLD', 0),
  /**
   * Embedder de Meilisearch (ADR 0002, décision 3) : c'est **Meilisearch** qui
   * calcule les vecteurs, pour les fiches à l'indexation et pour les requêtes à
   * la recherche. Par défaut (`huggingface`), il fait tourner un modèle
   * multilingue open-weight lui-même : **aucune clé à fournir**. `mistral` et
   * `openai-compatible` appellent une API d'embeddings.
   *
   * **Actif par défaut** quand le provider est utilisable ; `AI_EMBEDDINGS_ENABLED=false`
   * le coupe (recherche par mots-clés seuls), `=true` avec un provider API sans
   * identifiants échoue au démarrage. En `NODE_ENV=test`, coupé sauf demande
   * explicite.
   */
  embedder: {
    enabled: resolveEmbeddingsEnabled({
      provider,
      requested: env.get('AI_EMBEDDINGS_ENABLED'),
      configured: embedderConfigured(),
      nodeEnv: env.get('NODE_ENV'),
    }),
    provider,
    /** Endpoint de l'API d'embeddings (providers `mistral` et `openai-compatible`). */
    url: embedderUrl(),
    apiKey: provider === 'mistral' ? env.get('MISTRAL_API_KEY') : env.get('AI_API_KEY'),
    model: embedderModel(),
    /** Dimension demandée aux API ; le modèle `huggingface` impose la sienne. */
    dimensions: SEARCH_EMBEDDING_DIMENSIONS,
    /**
     * Distribution des scores sémantiques bruts du modèle : Meilisearch les
     * recale pour qu'ils se comparent aux scores par mots-clés. `null` : pas de
     * recalage (modèle non mesuré).
     */
    distribution: resolveScoreDistribution({
      provider,
      model: embedderModel(),
      mean: env.get('SEARCH_EMBEDDER_SCORE_MEAN'),
      sigma: env.get('SEARCH_EMBEDDER_SCORE_SIGMA'),
    }),
  },
  imageEmbedder,
}

export default searchConfig
