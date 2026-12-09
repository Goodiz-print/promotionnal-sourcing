import type { QueueName } from './queue.js'

/**
 * Seuils de supervision de la queue (#61). Au-delà, le worker est considéré
 * comme absent ou bloqué.
 */
export const QUEUE_THRESHOLDS = {
  /** Job `pending` / `delayed` dont l'échéance est dépassée depuis plus de 15 min. */
  pendingOverdueMs: 15 * 60_000,
  /** Job `active` acquis depuis plus de 30 min : worker figé ou tué en plein travail. */
  activeStuckMs: 30 * 60_000,
  /** Fenêtre des échecs remontés dans le rapport. */
  failedWindowMs: 24 * 60 * 60_000,
} as const

/**
 * Seuils propres à chaque file (#333). Un retard sur `bulk` est normal pendant un
 * import, un retard sur `critical` (mails) doit alerter vite. `default` garde les
 * seuils historiques. Une file inconnue (job resté sur un ancien nom) prend ceux
 * de `default`.
 */
export const QUEUE_HEALTH_THRESHOLDS: Record<QueueName, QueueThresholds> = {
  critical: { pendingOverdueMs: 5 * 60_000, activeStuckMs: QUEUE_THRESHOLDS.activeStuckMs },
  default: {
    pendingOverdueMs: QUEUE_THRESHOLDS.pendingOverdueMs,
    activeStuckMs: QUEUE_THRESHOLDS.activeStuckMs,
  },
  // Les imports n'ont pas de timeout : un job actif plusieurs heures n'est pas figé.
  bulk: { pendingOverdueMs: 6 * 60 * 60_000, activeStuckMs: 6 * 60 * 60_000 },
}

export interface QueueThresholds {
  pendingOverdueMs: number
  activeStuckMs: number
}

/**
 * Priorité par défaut de @boringnode/queue et pondération du score d'un job
 * (`priorité × 1e13 + date de mise en file en ms`). Ces valeurs reproduisent
 * `calculateScore` de la lib (non exportée) : un job `pending` n'a pas d'échéance,
 * sa date de mise en file se lit donc dans `score % QUEUE_PRIORITY_SCORE_MULTIPLIER`.
 */
export const QUEUE_DEFAULT_PRIORITY = 5
export const QUEUE_PRIORITY_SCORE_MULTIPLIER = 1e13

/**
 * Rapport de santé de la queue, produit par `HealthService.queueReport`.
 * `ok` ne dépend que du backlog et des jobs bloqués ; les échecs sont informatifs.
 * Déclaré en `type` : le rapport est une prop Inertia (tableau de bord, supervision
 * de la queue), qu'une `interface` ne satisferait pas.
 */
export type QueueHealthReport = {
  ok: boolean
  pendingOverdue: number
  oldestPendingAgeMs: number | null
  stuckActive: number
  failedLast24h: number
  checkedAt: string
  /** Détail par file (#333) ; les champs ci-dessus en sont la somme. */
  queues: QueueHealthByQueue[]
}

/** Santé d'une file, jugée avec ses propres seuils (`QUEUE_HEALTH_THRESHOLDS`). */
export type QueueHealthByQueue = {
  queue: string
  ok: boolean
  pendingOverdue: number
  oldestPendingAgeMs: number | null
  stuckActive: number
  failedLast24h: number
}

/** Compteurs bruts d'une file, lus par `HealthService.queueReport` (bigint en chaîne). */
export interface QueueHealthDbRow {
  queue: string
  overdue: string | number
  oldest: string | number | null
  stuck: string | number
  failed: string | number
}

/** Entrée du calcul pur `buildQueueHealthReport`. */
export interface QueueHealthInput {
  rows: QueueHealthDbRow[]
  now: Date
  /** Files à juger (celles du worker) ; les autres lignes sont ignorées. */
  queues: readonly string[]
}

/** Statut de la sonde « queue » de la surveillance plateforme (`queueProbeOutcome`). */
export interface QueueProbeOutcome {
  status: 'ok' | 'degraded' | 'down'
  detail: string | null
}
