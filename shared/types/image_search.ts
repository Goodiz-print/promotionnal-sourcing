import type { InterpretedFilters, SearchVocabulary } from './search_interpretation.js'
import type { ScoreDistribution } from './search.js'

/**
 * Recherche par image (lot 3 de la recherche, ADR 0007). L'acheteur envoie une
 * photo ; deux traitements partent en parallèle :
 *
 * - **similarité visuelle** : la photo est vectorisée (`ImageEmbeddingProvider`)
 *   et comparée aux vecteurs des images du catalogue (embedder `image` de l'index) ;
 * - **description** : un modèle vision la décrit en mots-clés et en déduit des
 *   filtres (catégorie, couleur, matière).
 *
 * La photo n'est jamais conservée : seuls son vecteur et les filtres déduits le
 * sont, une heure, dans `image_search_sessions`.
 */

/** Côté maximal (px) de l'image transmise aux modèles : borne le coût des appels. */
export const IMAGE_SEARCH_MAX_DIMENSION = 1024

/**
 * Nombre maximal de pixels décodés (≈ 40 Mpx). Un PNG ou WebP très compressible
 * peut tenir sous 5 Mo tout en déclarant des centaines de mégapixels : sharp
 * refuse alors l'image avant de la décoder.
 */
export const IMAGE_SEARCH_MAX_INPUT_PIXELS = 40_000_000

/** Longueur maximale de la requête générée. */
export const IMAGE_SEARCH_QUERY_MAX_LENGTH = 200

/** Paramètre d'URL du catalogue qui porte le jeton de la session (`image=<uuid>`). */
export const IMAGE_SEARCH_PARAM = 'image'

/** Durée de vie d'une session de recherche par image. */
export const IMAGE_SEARCH_SESSION_TTL_MINUTES = 60

/** Nom du second embedder Meilisearch, en source `userProvided` (ADR 0007). */
export const IMAGE_EMBEDDER = 'image'

/**
 * Champ booléen du document : la fiche a au moins une image vectorisée. Une
 * recherche par photo filtre dessus, sans quoi Meilisearch ajoute à la suite des
 * résultats les fiches sans vecteur, que rien ne rapproche de la photo.
 */
export const IMAGE_VECTOR_FIELD = 'hasImageVector'

/** Dimension des vecteurs d'image (Mistral Multimodal Embed : 1024). */
export const IMAGE_EMBEDDING_DIMENSIONS = 1024

/**
 * Fournisseurs d'embeddings d'image (`IMAGE_EMBEDDING_PROVIDER`) : `local`, un
 * modèle ouvert exécuté dans l'application (aucune photo ne sort, pas de clé) ;
 * `mistral`, l'API Mistral ou un déploiement privé de même format.
 */
export const IMAGE_EMBEDDING_PROVIDERS = ['local', 'mistral'] as const

export type ImageEmbeddingProviderName = (typeof IMAGE_EMBEDDING_PROVIDERS)[number]

export const DEFAULT_IMAGE_EMBEDDING_PROVIDER: ImageEmbeddingProviderName = 'local'

/**
 * Modèle local par défaut : SigLIP 2 base (Google, Apache 2.0, multilingue),
 * converti en ONNX. Image et texte dans le même espace, 768 dimensions.
 */
export const DEFAULT_LOCAL_IMAGE_EMBED_MODEL = 'onnx-community/siglip2-base-patch16-224-ONNX'

/**
 * Révision (commit Hugging Face) du modèle local par défaut. Épinglée : si le
 * dépôt change, les vecteurs calculés ensuite ne seraient plus comparables à ceux
 * déjà stockés, sans aucune erreur. Changer de révision, c'est changer de modèle :
 * `search:embed-images` puis `search:reindex`.
 */
export const DEFAULT_LOCAL_IMAGE_EMBED_REVISION = 'ba1f3b0843f24bc5417d38e19c37b287d719b2f4'

/**
 * Nombre maximal de pixels d'une image confiée au modèle local (50 mégapixels :
 * au-delà des photos de téléphone courantes). Un fichier de quelques Mo peut
 * déclarer des dimensions énormes et saturer la mémoire au décodage.
 */
export const LOCAL_IMAGE_MAX_PIXELS = 50_000_000

/** Dimension des vecteurs du modèle local par défaut. */
export const LOCAL_IMAGE_EMBEDDING_DIMENSIONS = 768

/** Dossier où le modèle local est téléchargé une fois, puis relu. */
export const DEFAULT_IMAGE_EMBEDDING_CACHE_DIR = 'tmp/models'

/**
 * Précision des deux tours du modèle local. Le texte est quantifié sur 8 bits
 * (283 Mo au lieu de 1,1 Go, à cause du vocabulaire multilingue) sans perte
 * mesurée ; la vision reste en 32 bits (372 Mo).
 */
export const LOCAL_IMAGE_TEXT_PRECISION = 'q8'
export const LOCAL_IMAGE_VISION_PRECISION = 'fp32'

/** Longueur fixe du texte donné à SigLIP, en jetons (celle de son entraînement). */
export const LOCAL_IMAGE_TEXT_MAX_TOKENS = 64

/** Rôles d'image indexés : la photo du produit seul, pas les mises en scène ni les marquages. */
export const IMAGE_EMBEDDING_ROLES = ['primary', 'view'] as const

/**
 * Poids du texte saisi dans le vecteur de requête quand il affine une photo
 * (`combineVectors`) : la photo reste dominante. À régler par `search:evaluate`.
 */
export const DEFAULT_IMAGE_TEXT_WEIGHT = 0.35

/** Clé `sessionStorage` de la miniature locale de la photo envoyée (jamais sur le serveur). */
export const IMAGE_SEARCH_THUMBNAIL_KEY = 'search:image-thumbnail'

/** Côté (px) de la miniature locale affichée dans la pastille. */
export const IMAGE_SEARCH_THUMBNAIL_SIZE = 96

/** Référentiel montré au modèle vision : il n'y choisit que catégorie, matières et couleurs. */
export type ImageVocabulary = Pick<SearchVocabulary, 'categories' | 'materials' | 'colors'>

/** Ce qu'on demande au modèle vision. */
export interface ImageDescriptionRequest {
  /** Image normalisée (JPEG). */
  image: Buffer
  mimeType: string
  /** Langue des mots-clés rendus. */
  locale: string
  vocabulary: ImageVocabulary
}

/**
 * Réponse **brute** du modèle vision : seuls les mots-clés sont garantis ; les
 * identifiants sont validés contre le référentiel par `sanitizeImageDescription`.
 */
export interface ImageDescription {
  /** Mots-clés produit, dans la langue de l'acheteur. */
  query: string
  categoryId?: unknown
  materialIds?: unknown
  colorIds?: unknown
}

/** Filtres qu'une photo peut poser : catégorie, et valeurs d'attribut (couleur, matière). */
export type ImageDeducedFilters = Pick<InterpretedFilters, 'categoryId' | 'attributeValueIds'>

/** Description validée : mots-clés nettoyés et filtres présents dans le référentiel. */
export interface ImageSearchDescription {
  query: string
  filters: ImageDeducedFilters
}

/**
 * Comment la photo est cherchée :
 * - `similarity` : par son vecteur (fournisseur d'embeddings d'image actif) ;
 * - `keywords` : par les mots-clés de sa description (repli, comportement d'avant
 *   le lot 3), posés comme terme de recherche modifiable.
 */
export type ImageSearchMode = 'similarity' | 'keywords'

/** Résultat de l'envoi d'une photo : de quoi rediriger vers le catalogue. */
export interface ImageSearchStart {
  sessionId: string
  mode: ImageSearchMode
  /** Terme à poser dans l'URL (mode `keywords` seulement). */
  query: string | null
  filters: ImageDeducedFilters
}

/** État de la recherche par image d'une page du catalogue (prop `imageSearch`). */
// Alias `type` et non `interface` : `inertia.render` n'accepte que des alias pour
// les props de page (une interface n'est pas assignable à son type JSON).
export type ImageSearchStateType = {
  /** Une session valide est attachée à l'URL : la pastille « photo » est affichée. */
  active: boolean
  mode: ImageSearchMode | null
  /** L'URL porte un jeton périmé, inconnu ou d'un autre compte : il est ignoré. */
  expired: boolean
}

/**
 * Accès au bouton « recherche par image » de la barre (prop partagée) :
 * `off` — fonction indisponible ou e-mail non vérifié, pas de bouton ;
 * `login` — visiteur anonyme, le bouton invite à se connecter ;
 * `enabled` — l'envoi est possible.
 */
export type ImageSearchAccess = 'off' | 'login' | 'enabled'

/** Réglages du fournisseur d'embeddings d'image (`config/search.ts`). */
export interface ImageEmbedderConfig {
  enabled: boolean
  provider: ImageEmbeddingProviderName
  model: string
  /** Révision épinglée du modèle local ; sans effet avec `mistral`. */
  revision: string
  /** Dossier de cache du modèle local ; sans effet avec `mistral`. */
  cacheDir: string
  url: string
  apiKey: string | undefined
  dimensions: number
  timeoutMs: number
  /**
   * Délai accordé à la vectorisation du **texte** qui affine une photo : elle est
   * faite à chaque page du catalogue, un fournisseur lent ne doit pas la figer.
   */
  textTimeoutMs: number
  /** Poids du texte quand il affine une photo. */
  textWeight: number
  /** Score minimal d'un résultat de similarité (0 = pas de seuil). */
  scoreThreshold: number
  /** Distribution des scores bruts, pour le recalage Meilisearch ; `null` : non mesurée. */
  distribution: ScoreDistribution | null
}

/** Bilan d'un passage de vectorisation des images d'un produit. */
export interface ImageEmbeddingSyncResult {
  embedded: number
  removed: number
  unchanged: number
  /** Images qui n'ont pas pu être vectorisées (fichier illisible, fournisseur en échec). */
  failed: number
}

/** Appelé après chaque lot du rattrapage : produits à réindexer et bilan cumulé. */
export type EmbeddingBatchHandler = (
  changedProductIds: number[],
  total: ImageEmbeddingSyncResult
) => Promise<void> | void

/** Ce qu'une session garde d'une photo : son vecteur (jamais la photo) et les filtres déduits. */
export interface ImageSearchSessionInput {
  userId: number
  /** `null` : similarité éteinte ou en échec, la photo est cherchée par mots-clés. */
  embedding: number[] | null
  model: string | null
  filters: ImageDeducedFilters
}

/** Recherche par image attachée à une page du catalogue. */
export interface ImageSearchContext {
  state: ImageSearchStateType
  /** Vecteur de la photo en mode `similarity`, sinon `null`. */
  vector: number[] | null
}

/** Durée de vie d'un vecteur de texte en cache (affinage d'une photo). */
export const IMAGE_TEXT_VECTOR_CACHE_TTL_MS = 60 * 60 * 1000

/** Nombre de vecteurs de texte gardés en cache (les plus anciens sont évincés). */
export const IMAGE_TEXT_VECTOR_CACHE_SIZE = 500

/** Entrée du cache des vecteurs de texte. */
export interface TextVectorCacheEntry {
  vector: number[]
  expiresAt: number
}

/** Rang toléré d'une fiche cherchée par sa propre image (deux fiches peuvent partager une photo). */
export const IMAGE_SELF_QUERY_RANK = 3
