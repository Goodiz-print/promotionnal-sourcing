import type { ContentLocale } from './i18n.js'
import type { AttributeValueGroup, ColorFilterGroup } from './catalogue_filters.js'
import type { OriginZone, ProductStockStatus } from './product.js'

/**
 * Nom de l'embedder Meilisearch. Les vecteurs sont **calculés par Meilisearch**
 * (modèle `huggingface` qu'il fait tourner lui-même par défaut, ou embedder
 * `rest` appelant une API d'embeddings — ADR 0002, décision 3) à partir du champ
 * `embeddingText` de chaque document : l'application n'appelle jamais le
 * provider, ni pour les fiches ni pour les requêtes.
 */
export const SEARCH_EMBEDDER = 'default'

/**
 * Où tourne le modèle d'embeddings (ADR 0002, décision 3) :
 *
 * - `huggingface` (**défaut**) — Meilisearch télécharge un modèle open-weight et
 *   le fait tourner lui-même : aucune clé, aucun coût par token, les textes ne
 *   quittent pas l'infrastructure. Demande de la RAM et du CPU sur son instance ;
 * - `mistral` — API Mistral, appelée par Meilisearch (clé `MISTRAL_API_KEY`) ;
 * - `openai-compatible` — tout endpoint parlant le protocole OpenAI `/embeddings`
 *   (OpenAI, Together, Ollama, vLLM…).
 */
export const EMBEDDER_PROVIDERS = ['huggingface', 'mistral', 'openai-compatible'] as const

export type EmbedderProvider = (typeof EMBEDDER_PROVIDERS)[number]

export const DEFAULT_EMBEDDER_PROVIDER: EmbedderProvider = 'huggingface'

/**
 * Modèle `huggingface` par défaut : multilingue (100+ langues), 768 dimensions,
 * environ 1 Go. Choix de compromis entre qualité et ressources d'une instance
 * Docker ; `multilingual-e5-small` (384) est plus léger, `multilingual-e5-large`
 * (1024) plus précis. À trancher par `node ace search:evaluate` sur de vraies
 * fiches.
 */
export const DEFAULT_HUGGINGFACE_MODEL = 'intfloat/multilingual-e5-base'

/** Dimension demandée aux API d'embeddings (`mistral-embed` : 1024 natifs). */
export const SEARCH_EMBEDDING_DIMENSIONS = 1024

/**
 * Document d'un produit dans l'index de recherche.
 *
 * Seuls les produits **visibles** (actifs, organisation vivante, non rejetés)
 * sont indexés — mais l'index n'est qu'un moteur de rattrapage : à la lecture,
 * les produits retournés sont rechargés depuis PostgreSQL, qui reste juge de la
 * visibilité (cf. `docs/search.md`).
 */
export interface ProductSearchDocument {
  id: number
  slug: string
  /**
   * Référence interne `<PRÉFIXE>-<NUMÉRO>`. La référence du fournisseur n'est
   * pas indexée : les acheteurs ne doivent pas pouvoir la retrouver.
   */
  reference: string
  categoryId: number
  supplierId: number
  madeInEurope: boolean
  originCountry: string | null
  /**
   * Zone de provenance dérivée (écart 9) pour le filtre à 3 états. `null` =
   * origine inconnue, exclue des cases France/Europe.
   */
  originZone: OriginZone | null
  /**
   * Statut de stock **agrégé** au niveau produit (plan L98) pour la facette
   * « Stock ». Dérivé des variantes actives par `ProductStockService` avec la
   * sémantique « priorité au disponible » et persisté sur `products.stock_status`
   * (colonne dérivée, recalée au backfill de `ProductIndexService`). `null` =
   * aucune variante active ne porte de statut → exclu de la facette.
   */
  stockStatus: ProductStockStatus | null
  /**
   * Prix du **palier le plus bas** (`products.price_min`, maintenu par
   * `ProductVariantService.refreshPriceRange`) émis en **nombre** (la colonne est
   * un décimal sérialisé en chaîne) pour le filtre d'intervalle et la facette à
   * buckets « Prix » (plan L125). `null` = sans palier ni prix. Devise d'affichage
   * par défaut (EUR) : pas de conversion multi-devises (cf. `docs/search.md`).
   */
  priceMin: number | null
  /**
   * Quantité minimum de commande (`products.min_quantity`) pour le filtre
   * d'intervalle et la facette à buckets « MOQ » (plan L125). `null` = non renseignée.
   */
  moq: number | null
  /**
   * Date de sortie en **timestamp Unix (secondes)** pour le filtre « Nouveautés »
   * (écart 5), ou `null`. Un nombre permet le filtre d'intervalle Meilisearch
   * (`releasedAt >= <seuil>`).
   */
  releasedAt: number | null
  /**
   * Filtre dérivé « Éco-responsable » (écart 4) : `true` si le produit déclare
   * du recyclé, porte une matière éco ou un label éco. Calculé par la plateforme
   * (`ProductEcoService`), jamais saisi.
   */
  isEco: boolean
  /** Valeurs de facettes (`attribute_values.id`), pour le filtre ET exact. */
  attributeValueIds: number[]
  /**
   * Identifiants des labels de conformité du produit (`certifications.id`, écart 4)
   * — facette **transverse aux catégories** (ÉTAPE 6). Filtre ET exact comme
   * `attributeValueIds` : `certificationIds = X AND certificationIds = Y` exige
   * **tous** les labels cochés. Donnée directe (pivot `product_certifications`),
   * jamais dérivée : `search:reindex` suffit à peupler la facette.
   */
  certificationIds: number[]
  /**
   * Facettes **aplaties par slug d'attribut** (`attributes.color`,
   * `attributes.color-shade`, `attributes.material`…) : chaque clé porte la ou
   * les valeurs de facette du produit pour cet attribut. Les attributs énumérés
   * (couleur famille N1, nuance N2, matière…) portent les **identifiants** de
   * valeur (`attribute_values.id`), les attributs numériques la **valeur brute**,
   * les attributs oui / non `[1]` quand ils valent oui (`FLAG_FACET_VALUE`).
   *
   * Complète `attributeValueIds` (qui mélange toutes les valeurs sans distinction
   * d'attribut et sert le filtre ET) : la forme aplatie donne les **distributions
   * de facettes** par attribut (compteurs par valeur, `facetDistribution`) et
   * pilote la barre de filtres dépendante de la catégorie. La couleur **famille**
   * (N1) est émise sous `attributes.color` même quand le produit ne porte qu'une
   * **nuance** (N2) : elle est dérivée du `parent_value_id` de la nuance.
   */
  attributes: Record<string, number[]>
  /** Nom par langue de contenu — `names.fr`, `names.en`… */
  names: Partial<Record<ContentLocale, string>>
  /** Description par langue de contenu. */
  descriptions: Partial<Record<ContentLocale, string>>
  /** Marque du produit (`products.brand`), cherchable telle quelle. */
  brand: string | null
  /** Mots-clés de la fiche par langue (`product_translations.keywords`). */
  keywords: Partial<Record<ContentLocale, string[]>>
  /** Arguments marketing par langue (`product_translations.marketing_points`). */
  marketingPoints: Partial<Record<ContentLocale, string[]>>
  /** SKU des variantes actives : retrouver une fiche en collant une référence. */
  skus: string[]
  /** Codes-barres (GTIN) des variantes actives. */
  gtins: string[]
  /** Noms des techniques de marquage possibles, par langue (« gravure laser »). */
  markingTechniques: Partial<Record<ContentLocale, string[]>>
  /**
   * Identifiants des techniques de marquage possibles (`marking_techniques.id`),
   * toutes positions confondues : facette transverse, filtre ET exact.
   */
  markingTechniqueIds: number[]
  /** Délai de production en jours (`products.lead_time_days`), filtrable. */
  leadTimeDays: number | null
  /**
   * Texte que Meilisearch vectorise (`documentTemplate` de l'embedder) : nom dans
   * la langue source, catégorie, facettes « attribut : valeur », début de la
   * description. Conçu pour la recherche, pas pour l'affichage (ADR 0002,
   * décision 4) ; toute modification de sa construction se répercute à la
   * prochaine synchronisation du produit, ou par `search:reindex`.
   */
  embeddingText: string
  /**
   * Vecteurs fournis par l'application (embedder `userProvided`, ADR 0007) :
   * `image` porte un vecteur par image indexable du produit (rôles `primary` et
   * `view`), ou `null` quand il n'en a aucune. Absent quand la similarité
   * visuelle est éteinte. L'embedder de texte (`default`), lui, est calculé par
   * Meilisearch à partir de `embeddingText`.
   */
  _vectors?: { image: number[][] | null }
  /**
   * La fiche a au moins une image vectorisée (`IMAGE_VECTOR_FIELD`) : filtre des
   * recherches par photo. Absent quand la similarité visuelle est éteinte.
   */
  hasImageVector?: boolean
}

/** Résultat d'une synchronisation de produits vers l'index. */
export interface ProductSyncResult {
  indexed: number
  removed: number
}

/**
 * Filtres exacts d'une recherche, **déjà résolus** : chaque critère est un
 * pré-filtre booléen appliqué avant le classement, jamais de la pertinence. Les
 * critères se combinent en ET ; à l'intérieur d'un critère, la combinaison est
 * dite sur chaque champ.
 *
 * Construit par `toEngineFilter` à partir des filtres du catalogue et du
 * référentiel, puis rendu deux fois à l'identique : en filtre Meilisearch
 * (`buildProductFilter`) et en requête PostgreSQL (`applyProductFilter`).
 */
export interface ProductSearchFilter {
  /**
   * Restreint la recherche à ces produits (`id IN […]`) : sert à savoir lesquels
   * des produits sponsorisés correspondent à la requête (cf. `docs/ads.md`).
   * Absent = pas de restriction ; **tableau vide = aucun produit**.
   */
  ids?: number[]
  /** Catégorie demandée **et ses sous-catégories**, en OU. Vide/absent = toutes. */
  categoryIds?: number[]
  /** Valeurs cochées, un groupe par attribut : OU (`any`) ou ET (`all`) dans le groupe. */
  attributeGroups?: AttributeValueGroup[]
  /** Couleurs : familles et nuances en un seul groupe OU. */
  color?: ColorFilterGroup | null
  /**
   * Valeurs absentes du référentiel, sur le champ plat `attributeValueIds` : une
   * contrainte par valeur, en ET.
   */
  attributeValueIds?: number[]
  /** Attributs oui / non exigés à « oui », par slug. */
  attributeFlags?: string[]
  /** Labels de conformité : ET, le produit porte **tous** les labels. */
  certificationIds?: number[]
  /** Fournisseurs : OU (un produit n'a qu'un fournisseur). */
  supplierIds?: number[]
  /** Zones de provenance **élargies** (« Europe » inclut la France), en OU. */
  originZones?: OriginZone[]
  /** Statuts de stock, en OU. */
  stockStatuses?: ProductStockStatus[]
  /** Tranches de prix `[min, max[` sur `priceMin`, en OU. */
  priceRanges?: NumericRangeFilter[]
  /**
   * Tranches d'attributs numériques sur `attributes.<slug>` : OU dans un slug, ET
   * entre slugs.
   */
  attributeRanges?: AttributeRangeFilter[]
  /**
   * Seuil « Nouveautés » en timestamp Unix (secondes) : ne garde que les
   * produits dont `releasedAt >= releasedAfter`.
   */
  releasedAfter?: number | null
  /** « Éco-responsable » : `true` ne garde que les produits `is_eco`. */
  isEco?: boolean
  /** Prix minimum, borne **incluse** (`priceMin >= priceFrom`). */
  priceFrom?: number | null
  /**
   * Plafonds, bornes **incluses** (`priceMin <= priceMax`, `moq <= moqMax`,
   * `leadTimeDays <= leadTimeMax`). Un produit sans la donnée est écarté.
   * Absent/`null` = pas de plafond.
   */
  priceMax?: number | null
  moqMax?: number | null
  leadTimeMax?: number | null
}

/**
 * Intervalle numérique `[min, max[` d'un filtre de recherche (plan L125) : borne
 * basse **incluse**, borne haute **exclue** ; une borne `null` est **ouverte**.
 * Même sémantique que le comptage par tranche (`sumRangeCount`), pas de double
 * comptage aux limites.
 */
export interface NumericRangeFilter {
  min: number | null
  max: number | null
}

/**
 * Intervalle numérique sur un attribut EAV, identifié par le **slug** de
 * l'attribut (champ d'index `attributes.<slug>`, cf. `facetField`).
 */
export interface AttributeRangeFilter extends NumericRangeFilter {
  slug: string
}

/**
 * Préfixe des champs de facette **aplatis par slug** dans l'index : l'attribut
 * de slug `color` est indexé sous le champ `attributes.color`. Ces champs sont
 * tous filtrables par le motif `FACET_FIELD_PATTERN` ; c'est ce champ qu'on
 * demande en `facets` pour obtenir ses distributions.
 */
export const FACET_FIELD_PREFIX = 'attributes'

/**
 * Motif des champs de facette aplatis (`attributes.*`), déclaré une fois dans les
 * `filterableAttributes` de l'index : tout attribut, présent ou à venir, est
 * filtrable sans réappliquer les réglages (ADR 0009).
 */
export const FACET_FIELD_PATTERN = `${FACET_FIELD_PREFIX}.*`

/**
 * Valeur indexée d'un attribut oui / non qui vaut **oui** (`attributes.<slug>` =
 * `[1]`) ; un non ou une valeur inconnue n'émet rien. Le filtre est
 * `attributes.<slug> = 1`.
 */
export const FLAG_FACET_VALUE = 1

/** Champ d'index d'une facette aplatie, depuis le slug de l'attribut. */
export function facetField(slug: string): string {
  return `${FACET_FIELD_PREFIX}.${slug}`
}

/**
 * Champ d'index de la facette **certifications** (écart 4, ÉTAPE 6). Contrairement
 * aux attributs EAV (dépendants de la catégorie, aplatis sous `attributes.<slug>`),
 * les labels de conformité sont **transverses aux catégories** : un seul champ
 * plat porte tous leurs identifiants. C'est ce champ qu'on déclare `filterableAttributes`
 * et qu'on demande en `facets` pour obtenir sa distribution (compteurs par label).
 */
export const CERTIFICATION_FACET_FIELD = 'certificationIds'

/**
 * Champ d'index de la facette **stock** (plan L98). Statut **agrégé** au niveau
 * produit (colonne dérivée `products.stock_status`), transverse aux catégories :
 * un seul champ plat porte le statut du produit. C'est ce champ qu'on déclare
 * `filterableAttributes` pour le filtre OU. Contrairement aux certifications, sa
 * distribution n'est **pas** demandée en `facets` : l'UI affiche de simples cases
 * (un enum fixe à trois valeurs), sans compteur par statut.
 */
export const STOCK_FACET_FIELD = 'stockStatus'

/**
 * Champ d'index de la facette **prix** (plan L125) : palier le plus bas
 * (`products.price_min`) émis en nombre. Transverse aux catégories, filtrable
 * (filtre d'intervalle) et facettable (distribution par valeur → buckets).
 */
export const PRICE_FACET_FIELD = 'priceMin'

/**
 * Champ d'index de la facette **MOQ** (plan L125) : quantité minimum de commande
 * (`products.min_quantity`). Transverse, filtrable et facettable, comme le prix.
 */
export const MOQ_FACET_FIELD = 'moq'

/**
 * Champ d'index des identifiants des techniques de marquage du produit. Plus
 * interrogé depuis l'incrément 3 des filtres du catalogue (ADR 0009) : il reste
 * émis et filtrable jusqu'au nettoyage de l'index (incrément 8).
 */
export const MARKING_TECHNIQUE_FACET_FIELD = 'markingTechniqueIds'

/** Champ de l'index qui porte le fournisseur d'un produit (facette « Fournisseur »). */
export const SUPPLIER_FACET_FIELD = 'supplierId'

/** Nombre de fournisseurs envoyés à la facette (les plus fournis d'abord). */
export const SUPPLIER_FACET_LIMIT = 100

/** Fournisseurs affichés d'emblée ; les autres se trouvent par le champ de recherche. */
export const SUPPLIER_FACET_VISIBLE = 8

/** Champ d'index de la catégorie : filtrable, et facettable pour les catégories suggérées. */
export const CATEGORY_FACET_FIELD = 'categoryId'

/** Champ d'index de la zone de provenance (facette « Provenance »). */
export const ORIGIN_FACET_FIELD = 'originZone'

/** Champ d'index du délai de production en jours (`products.lead_time_days`), filtrable. */
export const LEAD_TIME_FIELD = 'leadTimeDays'

/** Champ d'index de la date de sortie (timestamp Unix), filtrable et triable. */
export const RELEASED_AT_FIELD = 'releasedAt'

/**
 * Tris proposés sur les résultats d'une recherche. `relevance` (défaut) laisse
 * le classement du moteur ; les autres trient sur un champ `sortableAttributes`.
 */
export const PRODUCT_SEARCH_SORTS = [
  'relevance',
  'price_asc',
  'price_desc',
  'newest',
  'moq_asc',
] as const

export type ProductSearchSort = (typeof PRODUCT_SEARCH_SORTS)[number]

export const DEFAULT_PRODUCT_SEARCH_SORT: ProductSearchSort = 'relevance'

/**
 * Seuil de pertinence par défaut (`SEARCH_RANKING_SCORE_THRESHOLD`). Point de
 * départ prudent : il écarte les résultats sans rapport sans vider une recherche
 * approximative. À régler par `node ace search:evaluate` sur de vraies fiches.
 */
export const DEFAULT_RANKING_SCORE_THRESHOLD = 0.3

/**
 * Distribution des scores sémantiques bruts d'un modèle d'embeddings : Meilisearch
 * s'en sert pour les ramener autour de 0,5 (réglage `distribution` de l'embedder),
 * faute de quoi ils ne sont pas comparables aux scores par mots-clés.
 */
export interface ScoreDistribution {
  mean: number
  sigma: number
}

/**
 * Distribution mesurée pour le modèle `huggingface` par défaut
 * (`multilingual-e5-base`) sur le jeu de référence : tous les scores bruts tombent
 * entre 0,85 et 0,91, fiche pertinente ou non. Sans recalage, n'importe quel voisin
 * sémantique passe devant une correspondance exacte par mots-clés sur un champ
 * secondaire (marque, SKU) ou avec une faute de frappe (≈ 0,7 à 0,85), et le seuil
 * de pertinence n'écarte rien. Recalés, ils s'étalent d'environ 0,3 à 0,7.
 */
export const HUGGINGFACE_SCORE_DISTRIBUTION: ScoreDistribution = { mean: 0.88, sigma: 0.06 }

/** Nombre de produits montrés par l'aperçu sous la barre de recherche. */
export const SEARCH_PREVIEW_LIMIT = 6

/** Longueur minimale d'un terme pour lancer une recherche pendant la frappe. */
export const SEARCH_MIN_QUERY_LENGTH = 2

/** Longueur maximale d'un terme de recherche accepté par le serveur. */
export const SEARCH_MAX_QUERY_LENGTH = 200

/** Produit montré dans l'aperçu sous la barre de recherche. */
export interface SearchPreviewProductType {
  id: number
  slug: string
  name: string | null
  /** Vignette : variante `card` de l'image principale, repli sur l'original. */
  imageUrl: string | null
  /** Prix du palier le plus bas (décimal sérialisé), ou `null`. */
  priceMin: string | null
  currency: string
}

/** Réponse de l'aperçu de recherche (`GET /:locale/search/preview`). */
export interface SearchPreviewType {
  products: SearchPreviewProductType[]
  /** Nombre total de résultats de la recherche complète. */
  total: number
  /** Moteur de recherche indisponible : l'aperçu le dit au lieu de « aucun résultat ». */
  unavailable: boolean
}

/**
 * Groupe de termes équivalents poussé dans les synonymes du moteur : les noms
 * d'une entité du référentiel (catégorie, valeur d'attribut, certification,
 * technique de marquage) dans toutes les langues et ses synonymes saisis.
 */
export type SynonymGroup = string[]

/** Synonymes au format Meilisearch : chaque terme pointe vers ses équivalents. */
export type SynonymMap = Record<string, string[]>

/**
 * Distribution de facettes renvoyée par le moteur (`facetDistribution` de
 * Meilisearch) : par champ de facette (`attributes.color`), le nombre de
 * produits par valeur. Les clés de valeur sont des chaînes — identifiants de
 * valeur pour les attributs énumérés, nombres pour les numériques.
 */
export type FacetDistribution = Record<string, Record<string, number>>

/** Requête de distribution de facettes (`SearchEngine#facetDistribution`). */
export interface FacetDistributionRequest {
  /** Mots-clés : la distribution porte alors sur les résultats de la recherche. */
  query: string
  filter: ProductSearchFilter
  /** Champs de facette demandés (`attributes.color`…), via `facetField`. */
  facets: string[]
  /**
   * Classement du catalogue à reproduire (catégories suggérées) : poids du
   * sémantique et seuil de pertinence. Les documents que le seuil écarte ne sont
   * pas comptés. Absents : distribution par mots-clés seuls, sans seuil.
   */
  semanticRatio?: number
  rankingScoreThreshold?: number
}

/** Requête envoyée au moteur (`SearchEngine#search`). */
export interface ProductSearchRequest {
  /** Mots-clés saisis par l'utilisateur (tolérance aux fautes côté moteur). */
  query: string
  /**
   * Poids du sémantique, de 0 à 1. À 0, recherche par mots-clés seuls : Meilisearch
   * n'appelle pas l'API d'embeddings. Au-dessus, il vectorise lui-même `query`.
   */
  semanticRatio: number
  filter: ProductSearchFilter
  /** Page demandée, à partir de 1. */
  page: number
  perPage: number
  /** Tri des résultats ; absent ou `relevance` = classement du moteur. */
  sort?: ProductSearchSort
  /**
   * Score de pertinence minimal (0 à 1) : les résultats en dessous sont écartés
   * au lieu de compléter la liste avec des voisins sémantiques éloignés. Absent
   * ou 0 = pas de seuil.
   */
  rankingScoreThreshold?: number
  /**
   * Recherche par image (ADR 0007) : vecteur de requête calculé par
   * l'application (photo, éventuellement combinée au texte saisi). Présent, la
   * recherche est **purement vectorielle** sur l'embedder `image` ; `query` et
   * `semanticRatio` ne servent pas.
   */
  vector?: number[]
}

/** Ce que le rechargement PostgreSQL d'une recherche doit recontrôler et précharger. */
export interface SearchReloadOptions {
  /** Filtre résolu envoyé au moteur, revérifié sur la base. Absent : visibilité seule. */
  filter?: ProductSearchFilter
  /** Précharge la fiche fournisseur et son organisation. */
  withSupplier?: boolean
}

/** Réponse du moteur : identifiants ordonnés par pertinence et total. */
export interface ProductSearchHits {
  ids: number[]
  total: number
  /**
   * Score de pertinence de chaque identifiant (0 à 1, même ordre que `ids`), tel
   * que le moteur l'a calculé. Sert au calibrage (`search:evaluate`), jamais au
   * classement : l'ordre de `ids` fait foi.
   */
  scores?: number[]
}

/**
 * Famille d'une requête de référence : ce qu'elle éprouve dans le pipeline.
 */
export const REFERENCE_QUERY_KINDS = [
  'keyword',
  'multilingual',
  'typo',
  'criteria',
  'semantic',
  'image',
] as const

export type ReferenceQueryKind = (typeof REFERENCE_QUERY_KINDS)[number]

/** Valeur d'attribut d'une requête de référence : slug de l'attribut, slug de la valeur. */
export interface ReferenceQueryValue {
  attribute: string
  value: string
}

/**
 * Requête du jeu de référence (ADR 0002, décision 8) : une recherche, ses
 * filtres, et les fiches attendues sur le seed `full`.
 *
 * - `expected` : slugs attendus ;
 * - `exact` : le résultat doit être **exactement** `expected` (ET exact : ni
 *   plus, ni moins). Réservé aux requêtes à filtres : une recherche hybride
 *   complète toujours la liste avec des voisins sémantiques, un filtre non ;
 * - `rank` : nombre de premiers résultats où les fiches attendues doivent
 *   figurer (10 par défaut). Une requête sémantique sur un petit jeu le resserre :
 *   sinon, dans les 10 premiers, tout le seed y figure et la requête ne prouve rien ;
 * - `requiresEmbeddings` : requête qui n'a de sens qu'avec des vecteurs
 *   (sémantique, synonymes) — ignorée tant que la vectorisation est désactivée ;
 * - famille `image` : cherchée par vecteur sur l'embedder `image` (ADR 0007) —
 *   ignorée tant que la similarité visuelle est éteinte ou que les fiches
 *   attendues n'ont pas d'image vectorisée.
 */
export interface ReferenceQuery {
  id: string
  kind: ReferenceQueryKind
  query: string
  /** Valeurs demandées, chacune désignée par le slug de son attribut et le sien. */
  attributes?: ReferenceQueryValue[]
  /** Catégorie demandée, par slug. */
  category?: string
  /** Zones de provenance demandées (« Europe » inclut la France). */
  originZones?: OriginZone[]
  expected: string[]
  exact?: boolean
  rank?: number
  requiresEmbeddings?: boolean
  /**
   * Requête de famille `image` : slug de la fiche dont l'image principale sert
   * de requête (similarité visuelle). Absent : `query` est un texte, projeté
   * dans l'espace des images par le fournisseur d'embeddings d'image.
   */
  imageOf?: string
}

/** Résultat d'une requête du jeu de référence. */
export interface ReferenceQueryResult {
  id: string
  kind: ReferenceQueryKind
  query: string
  /** `skipped` : requête sémantique sans vecteurs disponibles. */
  status: 'passed' | 'failed' | 'skipped'
  /** Part des fiches attendues retrouvées dans les `rank` premières (10 par défaut). */
  recallAt10: number
  returned: string[]
  /** Score de pertinence de chaque fiche de `returned` (`null` : inconnu). */
  scores?: (number | null)[]
  missing: string[]
  unexpected: string[]
  latencyMs: number
}

/** Rapport d'une évaluation du jeu de référence. */
export interface SearchEvaluationReport {
  results: ReferenceQueryResult[]
  /** Rappel@10 moyen sur les requêtes évaluées (hors ignorées). */
  recallAt10: number
  passed: number
  failed: number
  skipped: number
  latencyP50Ms: number
  latencyP95Ms: number
}
