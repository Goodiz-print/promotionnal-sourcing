import { Meilisearch } from 'meilisearch'
import type { Embedders, GranularFilterableAttribute, Settings, Task } from 'meilisearch'
import { inject } from '@adonisjs/core'
import searchConfig from '#config/search'
import SearchEngine from '#services/search/search_engine'
import SearchSynonymService from '#services/search/search_synonym_service'
import { buildSynonymMap } from '#shared/helpers/search_synonyms'
import { SearchTaskFailedException } from '#exceptions/search_errors'
import {
  CATALOGUE_CEILING_FILTERS,
  ORIGIN_ZONES,
  PRODUCT_STOCK_STATUSES,
  type CatalogueCeilingFilter,
} from '#shared/types/product'
import {
  SEARCH_ID_PAGE_SIZE,
  SEARCH_TASKS_SHOWN,
  type SearchEngineInfo,
  type SearchTaskSummary,
} from '#shared/types/admin_search'
import {
  CERTIFICATION_FACET_FIELD,
  STOCK_FACET_FIELD,
  PRICE_FACET_FIELD,
  MOQ_FACET_FIELD,
  MARKING_TECHNIQUE_FACET_FIELD,
  SUPPLIER_FACET_FIELD,
  LEAD_TIME_FIELD,
  RELEASED_AT_FIELD,
  facetField,
  FACET_FIELD_PATTERN,
  SEARCH_EMBEDDER,
  type ProductSearchSort,
  type SynonymMap,
  type FacetDistribution,
  type FacetDistributionRequest,
  type NumericRangeFilter,
  type ProductSearchDocument,
  type ProductSearchFilter,
  type ProductSearchHits,
  type ProductSearchRequest,
} from '#shared/types/search'
import {
  IMAGE_EMBEDDER,
  IMAGE_VECTOR_FIELD,
  type ImageEmbedderConfig,
} from '#shared/types/image_search'

/** Texte vectorisé : `embeddingText` de chaque document, rien d'autre. */
const DOCUMENT_TEMPLATE = '{{ doc.embeddingText }}'

/**
 * Embedder de l'index (ADR 0002, décision 3) : c'est Meilisearch qui calcule les
 * vecteurs, à partir de `embeddingText`, pour les fiches et pour les requêtes.
 *
 * - `huggingface` (défaut) : Meilisearch télécharge le modèle et le fait tourner
 *   lui-même, sans clé. Sa dimension est celle du modèle (non déclarée) ;
 * - `mistral` / `openai-compatible` : embedder `rest` appelant l'API
 *   d'embeddings. Le format est celui de l'API OpenAI `/embeddings`, que Mistral
 *   partage : `input` reçoit un lot de textes, `data[].embedding` les vecteurs.
 *
 * `null` quand l'embedder est coupé : appliqué aux réglages, il retire un
 * embedder existant, et la recherche redevient par mots-clés seuls.
 */
export function buildEmbedders(
  embedder: typeof searchConfig.embedder,
  image: ImageEmbedderConfig = searchConfig.imageEmbedder
): Embedders {
  const text = buildTextEmbedder(embedder)
  if (!text && !image.enabled) return null
  return { ...text, ...buildImageEmbedder(image) }
}

/**
 * Embedder `image` (ADR 0007) : source `userProvided`, les vecteurs sont calculés
 * par l'application et fournis avec chaque document (`_vectors.image`) et chaque
 * requête. `distribution` recale ses scores bruts une fois mesurés.
 */
function buildImageEmbedder(image: ImageEmbedderConfig): NonNullable<Embedders> {
  if (!image.enabled) return {}
  return {
    [IMAGE_EMBEDDER]: {
      source: 'userProvided',
      dimensions: image.dimensions,
      ...(image.distribution ? { distribution: image.distribution } : {}),
    },
  }
}

/**
 * Embedders à envoyer à un index qui en porte déjà (`existing`, leurs noms).
 * Meilisearch **fusionne** les embedders reçus avec ceux en place : un embedder
 * coupé depuis la dernière application des réglages doit être nommé avec `null`,
 * sinon il resterait configuré — l'API d'embeddings continuerait d'être appelée,
 * ou l'embedder `image` continuerait d'exiger `_vectors.image` de chaque document.
 * Un index neuf (`existing` vide) reçoit `wanted` tel quel.
 */
export function withRemovedEmbedders(wanted: Embedders, existing: readonly string[]): Embedders {
  if (!wanted) return null
  const removed = existing.filter((name) => !(name in wanted))
  return { ...Object.fromEntries(removed.map((name) => [name, null])), ...wanted }
}

/** Embedder de texte (`default`), calculé par Meilisearch ; `null` s'il est coupé. */
function buildTextEmbedder(embedder: typeof searchConfig.embedder): Embedders {
  if (!embedder.enabled) return null

  // Le défaut (400 octets) tronquerait le texte : ~1 500 caractères suffisent
  // pour nom, catégorie, facettes et début de description.
  // `distribution` recale les scores sémantiques bruts, sinon tous voisins de 0,9
  // et placés devant les correspondances par mots-clés.
  const documentTemplate = {
    documentTemplate: DOCUMENT_TEMPLATE,
    documentTemplateMaxBytes: 2000,
    ...(embedder.distribution ? { distribution: embedder.distribution } : {}),
  }

  if (embedder.provider === 'huggingface') {
    return {
      [SEARCH_EMBEDDER]: { source: 'huggingFace', model: embedder.model, ...documentTemplate },
    }
  }

  return {
    [SEARCH_EMBEDDER]: {
      source: 'rest',
      url: embedder.url,
      apiKey: embedder.apiKey,
      dimensions: embedder.dimensions,
      ...documentTemplate,
      request: {
        model: embedder.model,
        input: ['{{text}}', '{{..}}'],
        // Les modèles OpenAI réduisent à la dimension demandée ; `mistral-embed`
        // produit toujours 1024 et refuserait le paramètre.
        ...(embedder.provider === 'mistral' ? {} : { dimensions: embedder.dimensions }),
      },
      response: { data: [{ embedding: '{{embedding}}' }, '{{..}}'] },
    },
  }
}

/**
 * Options vectorielles d'une recherche :
 * - `vector` fourni (recherche par image) : recherche purement vectorielle sur
 *   l'embedder `image`, avec le vecteur calculé par l'application ;
 * - sinon hybride sur l'embedder de texte, seulement si le sémantique pèse et que
 *   l'embedder existe — sans quoi Meilisearch n'appelle pas l'API d'embeddings.
 */
export function buildHybridOptions(
  request: Pick<ProductSearchRequest, 'vector' | 'semanticRatio'>,
  textEmbedderEnabled: boolean = searchConfig.embedder.enabled
) {
  if (request.vector) {
    return { vector: request.vector, hybrid: { embedder: IMAGE_EMBEDDER, semanticRatio: 1 } }
  }
  if (request.semanticRatio > 0 && textEmbedderEnabled) {
    return { hybrid: { embedder: SEARCH_EMBEDDER, semanticRatio: request.semanticRatio } }
  }
  return {}
}

/**
 * Filtre d'une recherche : celui du catalogue, restreint aux fiches à image
 * vectorisée quand la recherche part d'une photo (`vector`). Sans cette clause,
 * Meilisearch complète la liste avec les fiches sans vecteur, sans rapport.
 */
export function buildSearchFilter(
  request: Pick<ProductSearchRequest, 'vector' | 'filter'>
): string | undefined {
  const catalogue = buildProductFilter(request.filter)
  if (!request.vector) return catalogue
  const withImage = `${IMAGE_VECTOR_FIELD} = true`
  return catalogue ? `${catalogue} AND ${withImage}` : withImage
}

/** Réglages de l'index qui dépendent de la base (référentiel du catalogue). */
export interface ProductIndexSettingsInput {
  /** Synonymes métier dérivés du référentiel (`SearchSynonymService`). */
  synonyms?: SynonymMap
}

/**
 * Attributs cherchables, du plus au moins déterminant : Meilisearch classe un
 * terme trouvé dans le nom ou une référence avant le même terme trouvé dans la
 * description (règle de classement `attribute`).
 */
const SEARCHABLE_ATTRIBUTES = [
  'names',
  'reference',
  'skus',
  'gtins',
  'brand',
  'keywords',
  'markingTechniques',
  'marketingPoints',
  'descriptions',
]

/**
 * Facettes **aplaties par slug** (`attributes.<slug>`) : un seul motif rend tout
 * attribut filtrable, présent ou à venir — en ajouter un ne demande ni de
 * réappliquer les réglages ni de réindexer (ADR 0009). Réglage granulaire de
 * Meilisearch ≥ 1.14 :
 * - `equality` sert `=` / `IN` et les distributions de facettes ;
 * - `comparison` sert les tranches numériques (`>=`, `<`, cf. `rangeFieldClause`) ;
 * - `facetSearch` reste coupé : l'application ne cherche pas dans les valeurs.
 */
export const ATTRIBUTE_FACETS_RULE: GranularFilterableAttribute = {
  attributePatterns: [FACET_FIELD_PATTERN],
  features: { facetSearch: false, filter: { equality: true, comparison: true } },
}

/** Règle de tri Meilisearch de chaque tri proposé ; `relevance` n'en a pas. */
const SORT_RULES: Record<ProductSearchSort, string[] | undefined> = {
  relevance: undefined,
  price_asc: [`${PRICE_FACET_FIELD}:asc`],
  price_desc: [`${PRICE_FACET_FIELD}:desc`],
  newest: [`${RELEASED_AT_FIELD}:desc`],
  moq_asc: [`${MOQ_FACET_FIELD}:asc`],
}

/** Règle de tri du moteur pour ce tri ; `undefined` = classement par pertinence. */
export function buildProductSort(sort: ProductSearchSort | undefined): string[] | undefined {
  return sort ? SORT_RULES[sort] : undefined
}

/**
 * Réglages de l'index produits.
 *
 * - `names` / `descriptions` / `keywords`… sont des objets par langue : un seul
 *   attribut cherchable couvre toutes les langues, ajouter une langue ne change
 *   rien ici ;
 * - les attributs triables servent les tris proposés (`buildProductSort`) ;
 * - les synonymes viennent du référentiel (noms et `synonyms` des catégories,
 *   valeurs d'attribut, certifications, techniques de marquage) ;
 * - les attributs filtrables servent au ET exact côté moteur (facettes, pays,
 *   catégorie) ;
 * - les facettes **aplaties par slug** (`attributes.<slug>`) sont filtrables et
 *   facettables par un motif déclaré une fois (`ATTRIBUTE_FACETS_RULE`) : elles
 *   donnent les distributions par attribut (compteurs par valeur) ;
 * - l'embedder vectorise `embeddingText`, jamais les autres champs.
 */
export function productIndexSettings(input: ProductIndexSettingsInput = {}): Settings {
  const { synonyms = {} } = input
  return {
    searchableAttributes: SEARCHABLE_ATTRIBUTES,
    sortableAttributes: [PRICE_FACET_FIELD, MOQ_FACET_FIELD, RELEASED_AT_FIELD],
    synonyms,
    filterableAttributes: [
      // Restriction à une liste de produits (produits sponsorisés, `docs/ads.md`).
      'id',
      'categoryId',
      'supplierId',
      'madeInEurope',
      'originCountry',
      // Provenance à 3 états (écart 9) et filtre « Nouveautés » (écart 5).
      'originZone',
      RELEASED_AT_FIELD,
      // Filtre dérivé « Éco-responsable » (écart 4).
      'isEco',
      'attributeValueIds',
      // Labels de conformité (écart 4, ÉTAPE 6) : facette transverse aux
      // catégories, filtrable et facettable (distribution par label).
      CERTIFICATION_FACET_FIELD,
      // Statut de stock agrégé (plan L98) : facette transverse, filtrable.
      STOCK_FACET_FIELD,
      // Prix (palier le plus bas) et MOQ (plan L125) : facettes transverses à
      // buckets — filtre d'intervalle + distribution par valeur agrégée en tranches.
      PRICE_FACET_FIELD,
      MOQ_FACET_FIELD,
      // Techniques de marquage : facette transverse, ET exact comme les labels.
      MARKING_TECHNIQUE_FACET_FIELD,
      // Délai de production (jours) : filtre « livré en moins de N jours ».
      'leadTimeDays',
      // Fiches à image vectorisée : seules candidates d'une recherche par photo.
      IMAGE_VECTOR_FIELD,
      // Toujours en dernier : le motif couvre tous les `attributes.<slug>`.
      ATTRIBUTE_FACETS_RULE,
    ],
    // Les facettes prix/MOQ sont transverses (tout le catalogue) : la distribution
    // d'un champ numérique porte une entrée par valeur distincte. Le défaut (100)
    // tronquerait le comptage des buckets dès que le catalogue dépasse 100 prix (ou
    // MOQ) distincts ; on relève le plafond pour que les compteurs restent exacts.
    // Fournisseurs : valeurs triées par nombre de produits, pour que le plafond
    // ne garde jamais que les plus fournis (le défaut, alphabétique, garderait
    // les premiers identifiants).
    faceting: { maxValuesPerFacet: 1000, sortFacetValuesBy: { [SUPPLIER_FACET_FIELD]: 'count' } },
    embedders: buildEmbedders(searchConfig.embedder),
  }
}

const INDEX_NOT_FOUND = 'index_not_found'

/**
 * Clause d'un filtre à tranches sur un champ numérique (plan L125) : chaque
 * tranche devient `(field >= min AND field < max)` (borne basse incluse, haute
 * exclue ; borne `null` omise), les tranches se combinant en **OU** et le tout
 * groupé pour rester en ET avec les autres critères. `undefined` si aucune tranche
 * exploitable. Les bornes sont des nombres finis construits par l'application,
 * jamais du texte utilisateur — aucun échappement à prévoir.
 *
 * ATTENTION — champ tableau : `attributes.<slug>` est un `number[]`. Sur un
 * attribut numérique **mono-valué** (cas réel), `>= min AND < max` équivaut à
 * `[min, max[`. Sur un multi-valué, Meilisearch satisfait chaque borne dès qu'**un**
 * élément la satisfait (deux éléments distincts pourraient donc valider la tranche).
 */
function rangeFieldClause(
  field: string,
  ranges: readonly NumericRangeFilter[]
): string | undefined {
  const parts: string[] = []
  for (const range of ranges) {
    const bounds: string[] = []
    if (typeof range.min === 'number' && Number.isFinite(range.min)) {
      bounds.push(`${field} >= ${range.min}`)
    }
    if (typeof range.max === 'number' && Number.isFinite(range.max)) {
      bounds.push(`${field} < ${range.max}`)
    }
    if (bounds.length === 0) continue
    parts.push(bounds.length > 1 ? `(${bounds.join(' AND ')})` : bounds[0])
  }
  if (parts.length === 0) return undefined
  return parts.length > 1 ? `(${parts.join(' OR ')})` : parts[0]
}

/** Champ d'index de chaque plafond libre. */
const CEILING_FIELDS: Record<CatalogueCeilingFilter, string> = {
  priceMax: PRICE_FACET_FIELD,
  moqMax: MOQ_FACET_FIELD,
  leadTimeMax: LEAD_TIME_FIELD,
}

/**
 * Clauses des plafonds libres, bornes incluses (`priceMin <= 2`). Un document
 * sans la donnée (champ `null`) ne satisfait pas la comparaison : il est écarté.
 */
export function ceilingClauses(filter: ProductSearchFilter): string[] {
  return CATALOGUE_CEILING_FILTERS.flatMap((key) => {
    const value = filter[key]
    const valid = typeof value === 'number' && Number.isFinite(value)
    return valid ? [`${CEILING_FIELDS[key]} <= ${value}`] : []
  })
}

/**
 * Clause « fournisseur » : un produit n'a qu'un fournisseur, donc les fiches
 * cochées se combinent en OU (`IN`). Identifiants entiers, jamais du texte.
 */
export function supplierClauses(supplierIds: number[] | undefined): string[] {
  const ids = (supplierIds ?? []).map((id) => Number(id)).filter((id) => Number.isInteger(id))
  return ids.length > 0 ? [`${SUPPLIER_FACET_FIELD} IN [${ids.join(', ')}]`] : []
}

/**
 * Filtre Meilisearch d'une recherche : une clause par critère, jointes par `AND`.
 * Les valeurs sont des entiers et des booléens construits ici — jamais du texte
 * de l'utilisateur —, donc sans échappement à prévoir. `attributeValueIds = 3
 * AND attributeValueIds = 7` exige les **deux** valeurs : le ET fiable.
 */
export function buildProductFilter(filter: ProductSearchFilter): string | undefined {
  const clauses: string[] = []
  // Restriction à une liste de produits (produits sponsorisés). Une liste vide
  // ne doit rien renvoyer : `id < 0` n'est vrai pour aucun document (les
  // identifiants sont positifs), sans dépendre de la syntaxe d'un `IN []`.
  if (filter.ids) {
    const ids = filter.ids.map((id) => Number(id))
    clauses.push(ids.length > 0 ? `id IN [${ids.join(', ')}]` : 'id < 0')
  }
  if (filter.categoryId) clauses.push(`categoryId = ${Number(filter.categoryId)}`)
  if (filter.madeInEurope) clauses.push('madeInEurope = true')
  // Éco-responsable (écart 4) : filtre dérivé booléen.
  if (filter.isEco) clauses.push('isEco = true')
  for (const valueId of filter.attributeValueIds ?? []) {
    clauses.push(`attributeValueIds = ${Number(valueId)}`)
  }
  // Labels de conformité (écart 4, ÉTAPE 6) : ET exact comme les facettes —
  // une clause par label, `certificationIds = X AND certificationIds = Y` exige
  // les deux. Valeurs entières construites ici, jamais du texte utilisateur.
  for (const certificationId of filter.certificationIds ?? []) {
    clauses.push(`${CERTIFICATION_FACET_FIELD} = ${Number(certificationId)}`)
  }
  // Techniques de marquage : ET exact, une clause par technique cochée.
  clauses.push(
    ...(filter.markingTechniqueIds ?? []).map(
      (techniqueId) => `${MARKING_TECHNIQUE_FACET_FIELD} = ${Number(techniqueId)}`
    )
  )
  clauses.push(...supplierClauses(filter.supplierIds))
  // Provenance (écart 9) : les zones cochées se combinent en OU (France OU
  // Europe), groupées pour rester en ET avec les autres critères. Les valeurs
  // sont des littéraux de l'enum construits ici, jamais du texte utilisateur.
  const zones = (filter.originZones ?? []).filter((zone) => ORIGIN_ZONES.includes(zone))
  if (zones.length > 0) {
    clauses.push(`(${zones.map((zone) => `originZone = '${zone}'`).join(' OR ')})`)
  }
  // Stock (plan L98) : les statuts cochés se combinent en OU (disponible OU sur
  // commande), groupés pour rester en ET avec les autres critères. Littéraux de
  // l'enum construits ici, jamais du texte utilisateur.
  const statuses = (filter.stockStatuses ?? []).filter((status) =>
    PRODUCT_STOCK_STATUSES.includes(status)
  )
  if (statuses.length > 0) {
    clauses.push(`(${statuses.map((status) => `${STOCK_FACET_FIELD} = '${status}'`).join(' OR ')})`)
  }
  // Tranches numériques (plan L125) : prix (palier le plus bas) et MOQ, facettes
  // transverses à buckets ; OU entre tranches d'un même champ, groupé.
  const priceClause = rangeFieldClause(PRICE_FACET_FIELD, filter.priceRanges ?? [])
  if (priceClause) clauses.push(priceClause)
  const moqClause = rangeFieldClause(MOQ_FACET_FIELD, filter.moqRanges ?? [])
  if (moqClause) clauses.push(moqClause)
  // Plafonds libres (prix, MOQ, délai) : ET avec les tranches.
  clauses.push(...ceilingClauses(filter))
  // Tranches d'attributs EAV (plan L125) : regroupées par slug (OU interne entre
  // tranches d'un même attribut, ET entre attributs). Champ tableau
  // `attributes.<slug>` — cf. `rangeFieldClause`.
  const rangesBySlug = new Map<string, NumericRangeFilter[]>()
  for (const range of filter.attributeRanges ?? []) {
    const list = rangesBySlug.get(range.slug) ?? []
    list.push({ min: range.min, max: range.max })
    rangesBySlug.set(range.slug, list)
  }
  for (const [slug, ranges] of rangesBySlug) {
    const clause = rangeFieldClause(facetField(slug), ranges)
    if (clause) clauses.push(clause)
  }
  // Nouveautés (écart 5) : sorti depuis le seuil (timestamp Unix en secondes).
  if (typeof filter.releasedAfter === 'number') {
    clauses.push(`releasedAt >= ${Math.trunc(filter.releasedAfter)}`)
  }
  return clauses.length > 0 ? clauses.join(' AND ') : undefined
}

/**
 * Meilisearch (instance Docker, cf. `docs/deploiement.md`). Le client est créé
 * à la première utilisation ; l'index et ses réglages sont garantis une fois par
 * processus.
 */
@inject()
export default class MeilisearchEngine extends SearchEngine {
  readonly enabled = true

  #client?: Meilisearch
  #ready?: Promise<void>

  /**
   * `synonyms` est injecté en production (conteneur IoC) ; optionnel pour pouvoir
   * piloter le moteur sans base dans les tests unitaires — les synonymes sont
   * alors vides (réglages statiques seuls).
   */
  constructor(private synonyms?: SearchSynonymService) {
    super()
  }

  async upsert(documents: ProductSearchDocument[]): Promise<void> {
    if (documents.length === 0) return
    await this.ensureIndex()
    const index = this.client.index(searchConfig.index)
    // `addDocuments` remplace le document entier : une traduction retirée de la
    // base disparaît aussi de l'index (`updateDocuments` la fusionnerait).
    for (const task of index.addDocumentsInBatches(documents, searchConfig.batchSize)) {
      this.assertSucceeded(await task.waitTask(this.waitOptions))
    }
  }

  async search(request: ProductSearchRequest): Promise<ProductSearchHits> {
    // Pas de `ensureIndex` : une recherche ne crée rien. Un index absent (pas
    // encore de `search:reindex`) est une erreur que l'appelant traite en repli.
    const response = await this.client.index(searchConfig.index).search(request.query, {
      filter: buildSearchFilter(request),
      page: request.page,
      hitsPerPage: request.perPage,
      attributesToRetrieve: ['id'],
      showRankingScore: true,
      ...buildHybridOptions(request),
      ...this.rankingOptions(request),
    })

    return {
      ids: response.hits.map((hit) => Number(hit.id)),
      total: response.totalHits ?? response.hits.length,
      scores: response.hits.map((hit) => Number(hit._rankingScore ?? 0)),
    }
  }

  async facetDistribution(request: FacetDistributionRequest): Promise<FacetDistribution> {
    if (request.facets.length === 0) return {}

    // `limit: 0` : on ne veut que les compteurs, aucun hit. Pas de `ensureIndex`
    // (lecture seule) ; un index absent est une erreur traitée par l'appelant.
    const response = await this.client.index(searchConfig.index).search(request.query, {
      filter: buildProductFilter(request.filter),
      facets: request.facets,
      limit: 0,
      // Classement du catalogue, quand l'appelant le demande : mêmes documents
      // comptés que ceux que la recherche renverrait.
      ...buildHybridOptions({ semanticRatio: request.semanticRatio ?? 0 }),
      ...this.rankingOptions(request),
    })

    return response.facetDistribution ?? {}
  }

  async remove(ids: number[]): Promise<void> {
    if (ids.length === 0) return
    await this.ensureIndex()
    const task = await this.client.index(searchConfig.index).deleteDocuments(ids)
    this.assertSucceeded(await this.client.tasks.waitForTask(task.taskUid, this.waitOptions))
  }

  async replaceAll(batches: AsyncIterable<ProductSearchDocument[]>): Promise<number> {
    // L'index actif doit seulement exister pour l'échange : ses réglages ne sont
    // pas réappliqués ici. Un embedder `userProvided` qu'on vient d'allumer serait
    // refusé par Meilisearch tant que les documents en place n'ont pas de
    // `_vectors.image` — or c'est justement cette reconstruction qui les apporte.
    await this.ensureIndexExists(searchConfig.index)
    const staging = `${searchConfig.index}_next`

    // Un index temporaire laissé par un passage interrompu repart de zéro.
    await this.client.deleteIndexIfExists(staging)
    await this.createIndexWithSettings(staging)

    let count = 0
    try {
      const target = this.client.index(staging)
      for await (const batch of batches) {
        if (batch.length === 0) continue
        for (const task of target.addDocumentsInBatches(batch, searchConfig.batchSize)) {
          this.assertSucceeded(await task.waitTask(this.waitOptions))
        }
        count += batch.length
      }

      const swap = await this.client.swapIndexes([
        { indexes: [searchConfig.index, staging], rename: false },
      ])
      this.assertSucceeded(await this.client.tasks.waitForTask(swap.taskUid, this.waitOptions))
    } finally {
      // Après l'échange, `staging` porte l'ancien contenu ; en cas d'échec, le
      // contenu partiel. Dans les deux cas il n'a plus d'utilité.
      await this.client.deleteIndexIfExists(staging)
    }
    return count
  }

  async inspect(): Promise<SearchEngineInfo> {
    // `health` lève si le serveur est injoignable ; un état autre que `available`
    // est traité comme une panne.
    const health = await this.client.health()
    if (health.status !== 'available') throw new Error(`Meilisearch status: ${health.status}`)

    try {
      const stats = await this.client.index(searchConfig.index).getStats()
      return {
        indexExists: true,
        documents: stats.numberOfDocuments,
        indexing: stats.isIndexing,
        tasks: await this.recentTasks(),
      }
    } catch (error) {
      if ((error as { cause?: { code?: string } }).cause?.code !== INDEX_NOT_FOUND) throw error
      return { indexExists: false, documents: 0, indexing: false, tasks: await this.recentTasks() }
    }
  }

  async *documentIds(): AsyncGenerator<number[]> {
    for (let offset = 0; ; offset += SEARCH_ID_PAGE_SIZE) {
      let page
      try {
        page = await this.client
          .index(searchConfig.index)
          .getDocuments<{ id: number }>({ fields: ['id'], limit: SEARCH_ID_PAGE_SIZE, offset })
      } catch (error) {
        if ((error as { cause?: { code?: string } }).cause?.code === INDEX_NOT_FOUND) return
        throw error
      }
      if (page.results.length === 0) return
      yield page.results.map((document) => Number(document.id))
      if (page.results.length < SEARCH_ID_PAGE_SIZE) return
    }
  }

  /**
   * Tri et seuil de pertinence d'une recherche. Le seuil ne s'applique qu'au
   * classement par pertinence : sous un tri explicite (prix, nouveautés),
   * l'utilisateur demande toute la liste dans cet ordre.
   */
  private rankingOptions(request: Pick<ProductSearchRequest, 'sort' | 'rankingScoreThreshold'>) {
    const sort = buildProductSort(request.sort)
    if (sort) return { sort }
    const threshold = request.rankingScoreThreshold ?? 0
    return threshold > 0 ? { rankingScoreThreshold: threshold } : {}
  }

  /** Dernières tâches de l'index (plus récentes d'abord) : écritures, réglages, échecs. */
  private async recentTasks(): Promise<SearchTaskSummary[]> {
    const tasks = await this.client.tasks.getTasks({
      indexUids: [searchConfig.index],
      limit: SEARCH_TASKS_SHOWN,
    })
    return tasks.results.map((task) => ({
      uid: task.uid,
      type: task.type,
      status: task.status,
      enqueuedAt: task.enqueuedAt ?? null,
      finishedAt: task.finishedAt,
      error: task.error?.message ?? null,
    }))
  }

  /** Crée l'index actif et applique ses réglages (une fois par processus). */
  private ensureIndex(): Promise<void> {
    this.#ready ??= this.createIndexWithSettings(searchConfig.index).catch((error) => {
      this.#ready = undefined
      throw error
    })
    return this.#ready
  }

  /**
   * Réapplique les réglages de l'index courant (attributs filtrables, synonymes,
   * embedders) sans reconstruire les documents. No-op si l'index n'existe pas encore.
   */
  async refreshSettings(): Promise<void> {
    try {
      await this.client.getIndex(searchConfig.index)
    } catch (error) {
      // Index absent : rien à rafraîchir, le prochain `replaceAll` créera l'index.
      if ((error as { cause?: { code?: string } }).cause?.code === INDEX_NOT_FOUND) return
      throw error
    }
    await this.applySettings(searchConfig.index)
  }

  /**
   * Index existant : on réapplique seulement les réglages (idempotent, sans
   * effet s'ils n'ont pas changé). Absent : on le crée, clé primaire `id`.
   */
  private async createIndexWithSettings(uid: string): Promise<void> {
    await this.ensureIndexExists(uid)
    await this.applySettings(uid)
  }

  /** Crée l'index (clé primaire `id`) s'il est absent, sans toucher à ses réglages. */
  private async ensureIndexExists(uid: string): Promise<void> {
    try {
      await this.client.getIndex(uid)
    } catch (error) {
      if ((error as { cause?: { code?: string } }).cause?.code !== INDEX_NOT_FOUND) throw error
      const created = await this.client.createIndex(uid, { primaryKey: 'id' })
      this.assertSucceeded(await this.client.tasks.waitForTask(created.taskUid, this.waitOptions))
    }
  }

  /**
   * Applique les réglages à un index existant. Seuls les synonymes dépendent de
   * la base : les attributs filtrables aplatis (`attributes.<slug>`) sont couverts
   * par un motif statique.
   */
  private async applySettings(uid: string): Promise<void> {
    const groups = (await this.synonyms?.groups()) ?? []
    const wanted = productIndexSettings({ synonyms: buildSynonymMap(groups) })
    // Un embedder coupé depuis la dernière application doit être retiré nommément.
    const existing = Object.keys((await this.client.index(uid).getEmbedders()) ?? {})
    const settings = await this.client.index(uid).updateSettings({
      ...wanted,
      embedders: withRemovedEmbedders(wanted.embedders ?? null, existing),
    })
    this.assertSucceeded(await this.client.tasks.waitForTask(settings.taskUid, this.waitOptions))
  }

  private assertSucceeded(task: Task): void {
    if (task.status !== 'succeeded') throw new SearchTaskFailedException(task.error?.message)
  }

  private get waitOptions() {
    return { timeout: searchConfig.taskTimeoutMs }
  }

  private get client(): Meilisearch {
    this.#client ??= new Meilisearch({ host: searchConfig.host!, apiKey: searchConfig.apiKey })
    return this.#client
  }
}
