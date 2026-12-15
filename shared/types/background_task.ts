import type { TranslatableEntity } from '#shared/types/ai'
import type { SearchRunKind } from '#shared/types/admin_search'

/**
 * Tâches de fond suivies dans le bandeau du back-office : une demande longue
 * lancée par un membre de l'équipe et traitée par la queue.
 */
export const BACKGROUND_TASK_KINDS = [
  'translation_backfill',
  'import',
  'search_reindex',
  'search_evaluation',
  'announcement',
] as const

export type BackgroundTaskKind = (typeof BACKGROUND_TASK_KINDS)[number]

/** Type de tâche de fond d'une opération de recherche (réindexation, évaluation). */
export const SEARCH_RUN_TASK_KINDS = {
  reindex: 'search_reindex',
  evaluation: 'search_evaluation',
} as const satisfies Record<SearchRunKind, BackgroundTaskKind>

export const BACKGROUND_TASK_STATUSES = ['pending', 'running', 'succeeded', 'failed'] as const

export type BackgroundTaskStatus = (typeof BACKGROUND_TASK_STATUSES)[number]

/** États d'une tâche qui tourne encore (ou attend son tour dans la queue). */
export const ACTIVE_BACKGROUND_TASK_STATUSES: readonly BackgroundTaskStatus[] = [
  'pending',
  'running',
]

/** Durée pendant laquelle une tâche réussie reste dans le bandeau. */
export const BACKGROUND_TASK_DONE_VISIBLE_MS = 10_000

/** Intervalle de relecture du bandeau tant qu'une tâche est active. */
export const BACKGROUND_TASK_POLL_MS = 10_000

/** Intervalle de rotation du bandeau quand plusieurs tâches s'affichent. */
export const BACKGROUND_TASK_ROTATE_MS = 4_000

/** Longueur maximale du motif d'échec conservé. */
export const BACKGROUND_TASK_ERROR_MAX_LENGTH = 1000

/**
 * Contexte stocké avec la tâche (colonne `params`) : de quoi construire son
 * libellé et son lien. Chaque type n'en renseigne qu'une partie.
 */
export interface BackgroundTaskParams {
  /** Rattrapage limité à un type de contenu ; `null` pour tous. */
  entity?: TranslatableEntity | null
  importJobId?: number
  runId?: number
  announcementId?: number
  /** Fournisseur ciblé (réindexation limitée, import). */
  supplierName?: string | null
  /** Titre lisible (annonce, nom du fichier importé). */
  title?: string | null
}

/** Ligne de `background_tasks` telle que lue par `BackgroundTaskService` (sans modèle Lucid). */
export interface BackgroundTaskRow {
  id: number
  userId: number
  kind: BackgroundTaskKind
  status: BackgroundTaskStatus
  params: BackgroundTaskParams
  total: number | null
  processed: number
  failedCount: number
  enqueueDone: boolean
  error: string | null
  startedAt: Date | null
  finishedAt: Date | null
  dismissedAt: Date | null
  createdAt: Date
}

/** Avancement d'une tâche : seuls les champs fournis sont écrits. */
export interface BackgroundTaskProgressInput {
  processed?: number
  total?: number | null
}

/**
 * Paramètres de libellé exposés au client (sous-ensemble choisi de `params`).
 * `type` et non `interface` : une prop Inertia doit être un objet JSON, ce que
 * TypeScript ne vérifie que sur un alias (index implicite).
 */
export type BackgroundTaskLabelParams = {
  entity: TranslatableEntity | null
  supplierName: string | null
  title: string | null
}

/** Tâche telle qu'affichée dans le bandeau (alias : prop Inertia, cf. ci-dessus). */
export type BackgroundTaskView = {
  id: number
  kind: BackgroundTaskKind
  status: BackgroundTaskStatus
  processed: number
  total: number | null
  failedCount: number
  /** `null` : avancement inconnu, barre indéterminée. */
  percent: number | null
  label: BackgroundTaskLabelParams
  /** Écran du back-office où suivre la tâche, dans la langue de l'utilisateur. */
  href: string
  error: string | null
  finishedAt: string | null
}

/** Issue d'une tâche à compteur une fois ses éléments traités. */
export type BackgroundTaskOutcome = 'running' | 'succeeded' | 'failed'

/** Compteurs d'une tâche à éléments (rattrapage des traductions). */
export interface BackgroundTaskCounters {
  total: number | null
  processed: number
  failedCount: number
  enqueueDone: boolean
}

/** Toast à montrer quand une tâche change d'état côté client. */
export type BackgroundTaskToast = 'succeeded' | 'failed' | null

/** Toast dû au changement d'état d'une tâche vue par le client. */
export interface BackgroundTaskTransition {
  task: BackgroundTaskView
  toast: Exclude<BackgroundTaskToast, null>
}

/** Demande à enregistrer dans le registre. */
export interface BackgroundTaskStartInput {
  userId: number
  kind: BackgroundTaskKind
  params?: BackgroundTaskParams
}

/** Demande à enregistrer pour l'auteur d'une action admin (`startForActor`). */
export interface BackgroundTaskRequest {
  kind: BackgroundTaskKind
  params?: BackgroundTaskParams
}

/** Auteur d'une demande : absent (`null`) pour une commande ace ou un traitement automatique. */
export interface BackgroundTaskActor {
  id: number
}

/** Colonnes renvoyées après une écriture : de quoi diffuser l'événement. */
export interface BackgroundTaskEventDbRow {
  id: number
  user_id: number
  status: BackgroundTaskStatus
  processed: number
  total: number | null
  failed_count: number
}

/** Colonnes nécessaires pour décider de la clôture d'une tâche à éléments. */
export interface BackgroundTaskCounterDbRow extends BackgroundTaskEventDbRow {
  enqueue_done: boolean
}

/** Ligne `background_tasks` telle que renvoyée par `pg` (`params` parfois en texte). */
export interface BackgroundTaskDbRow extends BackgroundTaskCounterDbRow {
  kind: BackgroundTaskKind
  params: BackgroundTaskParams | string
  error: string | null
  started_at: Date | null
  finished_at: Date | null
  dismissed_at: Date | null
  created_at: Date
}
