import {
  ACTIVE_BACKGROUND_TASK_STATUSES,
  BACKGROUND_TASK_DONE_VISIBLE_MS,
  BACKGROUND_TASK_ERROR_MAX_LENGTH,
  type BackgroundTaskCounters,
  type BackgroundTaskDbRow,
  type BackgroundTaskKind,
  type BackgroundTaskLabelParams,
  type BackgroundTaskOutcome,
  type BackgroundTaskRow,
  type BackgroundTaskStatus,
  type BackgroundTaskToast,
  type BackgroundTaskTransition,
  type BackgroundTaskView,
} from '#shared/types/background_task'
import type { TaskUpdatedEvent } from '#shared/types/realtime'

/**
 * Écran du back-office où se suit chaque type de tâche (liste ; la fiche d'un
 * import précis est résolue par le transformer). Noms littéraux : le routeur
 * typé (`urlFor`) les vérifie.
 */
const TASK_ROUTES = {
  translation_backfill: 'admin.ai.index',
  import: 'admin.imports.index',
  search_reindex: 'admin.search.index',
  search_evaluation: 'admin.search.index',
  announcement: 'admin.announcements.index',
} as const satisfies Record<BackgroundTaskKind, string>

export type BackgroundTaskRouteName = (typeof TASK_ROUTES)[BackgroundTaskKind]

/** Nom de la route de l'écran d'une tâche. */
export function taskRouteOf(kind: BackgroundTaskKind): BackgroundTaskRouteName {
  return TASK_ROUTES[kind]
}

/** La tâche tourne-t-elle encore (ou attend-elle la queue) ? */
export function isTaskActive(status: BackgroundTaskStatus): boolean {
  return ACTIVE_BACKGROUND_TASK_STATUSES.includes(status)
}

/**
 * Pourcentage d'avancement, borné entre 0 et 100. `null` si le total est
 * inconnu : la barre est alors indéterminée. Un total nul vaut 100 % (rien à faire).
 */
export function taskProgressPercent(
  task: Pick<BackgroundTaskCounters, 'total' | 'processed' | 'failedCount'>
): number | null {
  if (task.total === null) return null
  if (task.total <= 0) return 100
  const done = task.processed + task.failedCount
  return Math.min(100, Math.max(0, Math.floor((done / task.total) * 100)))
}

interface VisibilityInput {
  status: BackgroundTaskStatus
  finishedAt: Date | null
  dismissedAt: Date | null
}

/**
 * Le bandeau montre une tâche active, une réussite récente (quelques secondes)
 * ou un échec que son auteur n'a pas encore fermé.
 */
export function isTaskVisible(task: VisibilityInput, now: Date): boolean {
  if (isTaskActive(task.status)) return true
  if (task.status === 'failed') return task.dismissedAt === null
  if (!task.finishedAt) return false
  return now.getTime() - task.finishedAt.getTime() < BACKGROUND_TASK_DONE_VISIBLE_MS
}

/** Date avant laquelle une réussite n'est plus montrée. */
export function taskDoneVisibleSince(now: Date): Date {
  return new Date(now.getTime() - BACKGROUND_TASK_DONE_VISIBLE_MS)
}

/**
 * Issue d'une tâche à éléments : en cours tant que la mise en file n'est pas
 * finie ou qu'il reste des éléments ; sinon réussie, ou en échec si aucun
 * élément n'a abouti alors qu'il y en avait.
 */
export function taskOutcome(counters: BackgroundTaskCounters): BackgroundTaskOutcome {
  const { total, processed, failedCount, enqueueDone } = counters
  if (!enqueueDone || total === null) return 'running'
  if (processed + failedCount < total) return 'running'
  const allFailed = total > 0 && processed === 0
  return allFailed ? 'failed' : 'succeeded'
}

/** Motif d'échec tronqué à la longueur stockée. */
export function truncateTaskError(message: string): string {
  if (message.length <= BACKGROUND_TASK_ERROR_MAX_LENGTH) return message
  return `${message.slice(0, BACKGROUND_TASK_ERROR_MAX_LENGTH - 1)}…`
}

/**
 * Toast à montrer quand le client voit une tâche changer d'état : seulement au
 * passage d'un état actif (ou inconnu) à un état final.
 */
export function taskTransitionToast(
  previous: BackgroundTaskStatus | undefined,
  next: BackgroundTaskStatus
): BackgroundTaskToast {
  if (previous !== undefined && !isTaskActive(previous)) return null
  if (next === 'succeeded' || next === 'failed') return previous === undefined ? null : next
  return null
}

/** Index suivant dans une rotation circulaire de `count` éléments. */
export function nextRotationIndex(index: number, count: number, step: 1 | -1 = 1): number {
  if (count <= 0) return 0
  return (((index + step) % count) + count) % count
}

/** Ligne SQL de `background_tasks` → `BackgroundTaskRow` (noms camelCase, `params` décodé). */
export function toBackgroundTaskRow(row: BackgroundTaskDbRow): BackgroundTaskRow {
  return {
    id: row.id,
    userId: row.user_id,
    kind: row.kind,
    status: row.status,
    params: typeof row.params === 'string' ? JSON.parse(row.params) : row.params,
    total: row.total,
    processed: row.processed,
    failedCount: row.failed_count,
    enqueueDone: row.enqueue_done,
    error: row.error,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    dismissedAt: row.dismissed_at,
    createdAt: row.created_at,
  }
}

/** Index courant ramené dans la liste (elle peut avoir raccourci entre deux tours). */
export function clampRotationIndex(index: number, count: number): number {
  if (count <= 0) return 0
  return Math.min(Math.max(0, index), count - 1)
}

/** Au moins une tâche tourne encore : le bandeau se relit périodiquement. */
export function hasActiveTask(tasks: readonly Pick<BackgroundTaskView, 'status'>[]): boolean {
  return tasks.some((task) => isTaskActive(task.status))
}

/**
 * Applique un événement temps réel `task.updated` à la liste du bandeau
 * (compteurs, état, pourcentage recalculé). Une tâche inconnue laisse la liste
 * inchangée : elle arrivera avec la prochaine relecture.
 */
export function mergeTaskEvent(
  tasks: readonly BackgroundTaskView[],
  event: TaskUpdatedEvent
): BackgroundTaskView[] {
  return tasks.map((task) => {
    if (task.id !== event.taskId) return task
    const { status, processed, total, failedCount } = event
    return {
      ...task,
      status,
      processed,
      total,
      failedCount,
      percent: taskProgressPercent({ total, processed, failedCount }),
    }
  })
}

/** Toasts à montrer entre deux états connus de la liste (passages actif → final). */
export function taskTransitionToasts(
  previous: readonly BackgroundTaskView[],
  next: readonly BackgroundTaskView[]
): BackgroundTaskTransition[] {
  const before = new Map(previous.map((task) => [task.id, task.status]))
  return next.flatMap((task) => {
    if (!before.has(task.id)) return []
    const toast = taskTransitionToast(before.get(task.id), task.status)
    return toast ? [{ task, toast }] : []
  })
}

/**
 * Délai avant de retirer une réussite du bandeau, compté depuis sa fin (ou
 * depuis maintenant si elle vient de finir côté client). `null` si la tâche
 * n'est pas réussie.
 */
export function taskDoneRemainingMs(
  task: Pick<BackgroundTaskView, 'status' | 'finishedAt'>,
  now: Date
): number | null {
  if (task.status !== 'succeeded') return null
  if (!task.finishedAt) return BACKGROUND_TASK_DONE_VISIBLE_MS
  const elapsed = now.getTime() - new Date(task.finishedAt).getTime()
  return Math.min(
    BACKGROUND_TASK_DONE_VISIBLE_MS,
    Math.max(0, BACKGROUND_TASK_DONE_VISIBLE_MS - elapsed)
  )
}

/**
 * Avancement lisible : « 412 / 1 834 » (éléments traités ou en échec sur le
 * total), « 412 » si le total est inconnu, `null` s'il n'y a rien à montrer.
 */
export function formatTaskProgress(
  task: Pick<BackgroundTaskView, 'processed' | 'failedCount' | 'total'>,
  locale: string
): string | null {
  const format = new Intl.NumberFormat(locale)
  const done = task.processed + task.failedCount
  if (task.total !== null) return `${format.format(done)} / ${format.format(task.total)}`
  return done > 0 ? format.format(done) : null
}

/** Précisions du libellé (contenu ciblé, fournisseur, titre), dans cet ordre. */
export function taskSubject(
  label: BackgroundTaskLabelParams,
  entityName: string | null
): string | null {
  const parts = [entityName, label.supplierName, label.title].filter(
    (part): part is string => typeof part === 'string' && part.trim() !== ''
  )
  return parts.length > 0 ? parts.join(' · ') : null
}
