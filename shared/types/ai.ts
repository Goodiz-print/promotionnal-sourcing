import type { TranslationLocale } from '#shared/types/i18n'
/**
 * Fournisseurs du modèle de langage (traduction et description d'image), **par
 * ordre de préférence** : le premier dont la clé d'API est présente est utilisé
 * (`resolveLlmProvider`), Claude avant Mistral. Sans rapport avec `AI_PROVIDER`,
 * qui choisit le fournisseur d'**embeddings** (`shared/types/search.ts`) : Claude
 * n'en propose pas.
 */
export const LLM_PROVIDERS = ['claude', 'mistral'] as const
export type LlmProvider = (typeof LLM_PROVIDERS)[number]

/** Clé d'API de chaque fournisseur (absente ou vide : fournisseur non configuré). */
export type LlmApiKeys = Record<LlmProvider, string | undefined>

/**
 * Clé du texte « Destinataires et sous-traitants » de la politique de
 * confidentialité (`privacy.sections.destinataires.*`) : il nomme le sous-traitant
 * qui reçoit les photos de la recherche par image, donc dépend du fournisseur.
 */
export const PRIVACY_PROCESSOR_BODY_KEYS: Record<LlmProvider, string> = {
  mistral: 'body',
  claude: 'bodyClaude',
}

/** Ce qu'il faut pour savoir quelle clé d'API sert au fournisseur actif. */
export interface LlmCredentials {
  provider: LlmProvider
  mistral: { apiKey?: string }
  claude: { apiKey?: string }
}

/** Tarif par million de tokens (absent : coût non estimé). */
export interface LlmPricing {
  inputPerMillion?: number
  outputPerMillion?: number
}

/** Modèles et plafond de sortie d'un fournisseur de modèle de langage. */
export interface LlmModels {
  translation: string
  vision: string
  visionMaxTokens: number
  /** Interprétation des requêtes de recherche : modèle rapide (délai de 3 s). */
  search: string
  searchMaxTokens: number
}

/** Formats d'image acceptés par l'API Claude. */
export const CLAUDE_IMAGE_MEDIA_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
] as const
export type ClaudeImageMediaType = (typeof CLAUDE_IMAGE_MEDIA_TYPES)[number]

/**
 * Entités traduisibles par le fournisseur IA : table de traduction, clé étrangère et
 * champs texte traduits (registre dans `TranslationService`).
 */
export const TRANSLATABLE_ENTITIES = [
  'product',
  'category',
  'attribute',
  'attribute_value',
  'certification',
  'marking_technique',
] as const

export type TranslatableEntity = (typeof TRANSLATABLE_ENTITIES)[number]

/** Tables de traduction et champs texte traduits, par type d'entité. */
export const ENTITY_TRANSLATION_TABLES: Record<
  TranslatableEntity,
  { table: string; foreignKey: string; parentTable: string; fields: readonly string[] }
> = {
  product: {
    table: 'product_translations',
    foreignKey: 'product_id',
    parentTable: 'products',
    fields: ['name', 'description'],
  },
  category: {
    table: 'category_translations',
    foreignKey: 'category_id',
    parentTable: 'categories',
    fields: ['name'],
  },
  attribute: {
    table: 'attribute_translations',
    foreignKey: 'attribute_id',
    parentTable: 'attributes',
    fields: ['name'],
  },
  attribute_value: {
    table: 'attribute_value_translations',
    foreignKey: 'attribute_value_id',
    parentTable: 'attribute_values',
    fields: ['label'],
  },
  certification: {
    table: 'certification_translations',
    foreignKey: 'certification_id',
    parentTable: 'certifications',
    fields: ['name'],
  },
  marking_technique: {
    table: 'marking_technique_translations',
    foreignKey: 'marking_technique_id',
    parentTable: 'marking_techniques',
    fields: ['name'],
  },
}

/** Tokens consommés par un appel IA (remplis par le fournisseur quand l'API les renvoie). */
export interface TranslationUsage {
  promptTokens: number
  completionTokens: number
}

/** Durée de conservation du journal des appels IA (jours) : au-delà, les lignes sont purgées. */
export const AI_CALL_RETENTION_DAYS = 90

/** Services IA journalisés dans `ai_calls`. */
export const AI_SERVICES = ['translation', 'search_interpretation'] as const
export type AiService = (typeof AI_SERVICES)[number]

/** `truncated` : réponse coupée par le plafond de sortie (le lot est alors scindé). */
export const AI_CALL_STATUSES = ['success', 'truncated', 'failed'] as const
export type AiCallStatus = (typeof AI_CALL_STATUSES)[number]

/** Un appel au fournisseur IA, tel qu'enregistré dans `ai_calls`. */
export interface AiCallRecord {
  service: AiService
  model: string
  entity: TranslatableEntity | null
  entityId: number | null
  sourceLocale: string | null
  targetLocales: string[]
  usage: TranslationUsage
  durationMs: number
  status: AiCallStatus
  error: string | null
}

/**
 * Une entité à traduire dans plusieurs locales. Toutes les locales cibles sont
 * traduites par **un seul** appel IA (#75).
 */
export interface TranslationTarget {
  entity: TranslatableEntity
  entityId: number
  sourceLocale: string
  targetLocales: string[]
}

/** Options du rattrapage des traductions (`translation:backfill`). */
export interface TranslationBackfillOptions {
  /** Types d'entité à traiter ; tous par défaut. */
  entities?: readonly TranslatableEntity[]
  /** Nombre maximum d'entités mises en file **par type** (échantillon de mesure). */
  limit?: number
  /**
   * Restreint les produits à ceux d'une fiche fournisseur : traduction du
   * catalogue d'une fiche qui vient d'être rattachée, donc publiée (#240).
   */
  supplierId?: number
  /** Tâche de fond du bandeau admin (absente pour le rattachement automatique). */
  taskId?: number
}

/** Traduction d'une entité à mettre en file, rattachée ou non à une tâche de fond. */
export interface TranslationQueueInput {
  entity: TranslatableEntity
  entityId: number
  sourceLocale: TranslationLocale
  /** Tâche de fond du bandeau admin (rattrapage demandé depuis le back-office). */
  taskId?: number
}

/** Type d'entité parcouru par le rattrapage, et la tâche de fond qui le suit. */
export interface TranslationBackfillTarget {
  entity: TranslatableEntity
  taskId?: number
}

/** Lot d'entités à rattraper : après `afterId`, au plus `size`, éventuellement d'une fiche. */
export interface TranslationBackfillBatch {
  afterId: number
  size: number
  supplierId?: number
}

/** Une entité à traduire : identifiant et langue source. */
export interface TranslationBackfillRow {
  id: number
  sourceLocale: string
}

/** Avancement du rattrapage d'un type : mises en file réussies, dernier identifiant traité. */
export interface TranslationBackfillProgress {
  queued: number
  afterId: number
}

/** Résultat du rattrapage d'un type : mises en file réussies, et arrêt sur refus de la file. */
export interface TranslationBackfillEntityResult {
  queued: number
  failed: boolean
}

/**
 * Résultat du rattrapage : entités réellement mises en file, par type, et
 * `failed` si la file a refusé un job (le rattrapage s'arrête alors, il est
 * relançable sans surcoût).
 */
export interface TranslationBackfillReport {
  queued: Record<TranslatableEntity, number>
  failed: boolean
}

/** `called` si le fournisseur IA a été appelé, `skipped` si toutes les locales étaient à jour. */
export type TranslationOutcome = 'called' | 'skipped'

/** Morceau de message multimodal (texte ou image en URL / data URL). */
export type MistralContentChunk =
  { type: 'text'; text: string } | { type: 'image_url'; imageUrl: string }

/**
 * Format de réponse Mistral : objet JSON libre, ou **sortie structurée** contrainte
 * par un schéma JSON (`strict`).
 */
export type MistralResponseFormat =
  | { type: 'json_object' }
  | {
      type: 'json_schema'
      jsonSchema: { name: string; schemaDefinition: Record<string, unknown>; strict: boolean }
    }

/** Options d'un appel au SDK Mistral : délai et interruption. */
export interface MistralRequestOptions {
  timeoutMs?: number
  signal?: AbortSignal
}

/** Réponse d'une complétion Mistral : ce que traducteur, vision et recherche en lisent. */
export interface MistralChatResponse {
  choices: Array<{ message: { content?: unknown }; finishReason?: unknown }>
  usage?: { promptTokens?: number; completionTokens?: number }
}

/** Sous-ensemble du SDK Mistral dont dépendent le traducteur et la vision (injectable en test). */
export interface MistralChatClientLike {
  chat: {
    complete(
      request: {
        model: string
        messages: Array<{ role: 'system' | 'user'; content: string | MistralContentChunk[] }>
        responseFormat: MistralResponseFormat
        temperature: number
        maxTokens: number
      },
      options?: MistralRequestOptions
    ): Promise<MistralChatResponse>
  }
}
