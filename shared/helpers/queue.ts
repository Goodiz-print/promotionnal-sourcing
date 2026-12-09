import { QUEUE_DEFAULT_CONCURRENCY, QUEUE_NAMES, type QueueName } from '../types/queue.js'
import {
  QUEUE_HEALTH_THRESHOLDS,
  type QueueHealthByQueue,
  type QueueHealthDbRow,
  type QueueHealthInput,
  type QueueHealthReport,
  type QueueJobTiming,
  type QueueProbeOutcome,
  type QueueThresholds,
  type RawSql,
} from '../types/health.js'

const isQueueName = (name: string): name is QueueName =>
  (QUEUE_NAMES as readonly string[]).includes(name)

/**
 * Files servies par un worker (`QUEUE_NAMES`, ex. `critical,default`). Absente
 * ou vide : toutes les files, par ordre de priorité. Lève sur un nom inconnu, pour
 * qu'une faute de frappe fasse échouer le démarrage au lieu de laisser une file
 * sans worker. L'ordre saisi est conservé (c'est l'ordre de priorité du worker).
 */
export function parseQueueNames(raw: string | undefined): QueueName[] {
  const names = (raw ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '')
  if (names.length === 0) return [...QUEUE_NAMES]

  const unknown = names.filter((name) => !isQueueName(name))
  if (unknown.length > 0) {
    throw new Error(`Unknown queue(s): ${unknown.join(', ')} (expected ${QUEUE_NAMES.join(', ')})`)
  }
  return [...new Set(names as QueueName[])]
}

/**
 * Concurrence d'un worker (`QUEUE_CONCURRENCY`). Absente ou vide : 5. Lève si ce
 * n'est pas un entier strictement positif.
 */
export function parseQueueConcurrency(raw: string | undefined): number {
  const value = (raw ?? '').trim()
  if (value === '') return QUEUE_DEFAULT_CONCURRENCY

  const concurrency = Number(value)
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new Error(`QUEUE_CONCURRENCY must be a positive integer, got "${value}"`)
  }
  return concurrency
}

/** Seuils de supervision d'une file ; une file inconnue prend ceux de `default`. */
export function queueHealthThresholds(queue: string): QueueThresholds {
  return isQueueName(queue) ? QUEUE_HEALTH_THRESHOLDS[queue] : QUEUE_HEALTH_THRESHOLDS.default
}

const EMPTY_QUEUE_ROW = { overdue: 0, oldest: null, stuck: 0, failed: 0 }

function queueHealthOf(queue: string, found: QueueHealthDbRow | undefined, nowMs: number) {
  const row = found ?? EMPTY_QUEUE_ROW
  const pendingOverdue = Number(row.overdue)
  const stuckActive = Number(row.stuck)
  return {
    queue,
    ok: pendingOverdue === 0 && stuckActive === 0,
    pendingOverdue,
    oldestPendingAgeMs: row.oldest === null ? null : nowMs - Number(row.oldest),
    stuckActive,
    failedLast24h: Number(row.failed),
  } satisfies QueueHealthByQueue
}

const sumOf = (
  queues: QueueHealthByQueue[],
  key: 'pendingOverdue' | 'stuckActive' | 'failedLast24h'
) => queues.reduce((total, queue) => total + queue[key], 0)

/**
 * Rapport de santé à partir des compteurs par file (#333). Chaque file servie est
 * présente, même vide ; les totaux agrègent les files, `ok` exige qu'elles le
 * soient toutes, et l'âge du plus ancien retard est le plus grand des files.
 */
export function buildQueueHealthReport(input: QueueHealthInput): QueueHealthReport {
  const nowMs = input.now.getTime()
  const rows = new Map(input.rows.map((row) => [row.queue, row]))
  const queues = [...new Set(input.queues)].map((queue) =>
    queueHealthOf(queue, rows.get(queue), nowMs)
  )
  const ages = queues.flatMap((queue) =>
    queue.oldestPendingAgeMs === null ? [] : [queue.oldestPendingAgeMs]
  )

  return {
    ok: queues.every((queue) => queue.ok),
    pendingOverdue: sumOf(queues, 'pendingOverdue'),
    oldestPendingAgeMs: ages.length === 0 ? null : Math.max(...ages),
    stuckActive: sumOf(queues, 'stuckActive'),
    failedLast24h: sumOf(queues, 'failedLast24h'),
    checkedAt: input.now.toISOString(),
    queues,
  }
}

/** Ex. `critical: 3 overdue, 1 stuck` : ce qui rend une file malade. */
function queueProblemOf(queue: QueueHealthByQueue): string {
  const problems = [
    queue.pendingOverdue > 0 ? `${queue.pendingOverdue} overdue` : null,
    queue.stuckActive > 0 ? `${queue.stuckActive} stuck` : null,
  ].filter((problem) => problem !== null)
  return `${queue.queue}: ${problems.join(', ')}`
}

/**
 * Statut de la sonde « queue » de la surveillance plateforme (#179, #333). Un
 * retard hors `bulk` veut dire que personne ne consomme : `down`. Un retard de
 * `bulk` (import en cours) ou des jobs figés : `degraded`. Le détail nomme les files.
 */
export function queueProbeOutcome(report: QueueHealthReport): QueueProbeOutcome {
  const sick = report.queues.filter((queue) => !queue.ok)
  if (sick.length === 0) return { status: 'ok', detail: null }

  const detail = sick.map(queueProblemOf).join('; ')
  const consumerMissing = sick.some((queue) => queue.queue !== 'bulk' && queue.pendingOverdue > 0)
  return { status: consumerMissing ? 'down' : 'degraded', detail }
}

/** Job `pending` / `delayed` dont l'échéance dépasse le seuil de retard de sa file. */
export function isQueueJobOverdue(job: QueueJobTiming, now: number): boolean {
  const waiting = job.status === 'pending' || job.status === 'delayed'
  if (!waiting || job.dueAt === null) return false
  return job.dueAt <= now - queueHealthThresholds(job.queue).pendingOverdueMs
}

/** Job `active` acquis (bail non renouvelé) depuis plus que le seuil de sa file. */
export function isQueueJobStuck(job: QueueJobTiming, now: number): boolean {
  if (job.status !== 'active' || job.acquiredAt === null) return false
  return job.acquiredAt <= now - queueHealthThresholds(job.queue).activeStuckMs
}

/**
 * Expression SQL `case queue when … end` donnant, pour la file de chaque ligne,
 * la limite `now - seuil` (filtre « bloqués » de la liste admin). Les files
 * inconnues prennent le seuil de `default`.
 */
export function queueLimitSql(threshold: keyof QueueThresholds, now: number): RawSql {
  const limit = (queue: string) => now - queueHealthThresholds(queue)[threshold]
  return {
    sql: `case queue ${QUEUE_NAMES.map(() => 'when ? then ?::bigint').join(' ')} else ?::bigint end`,
    bindings: [...QUEUE_NAMES.flatMap((queue) => [queue, limit(queue)]), limit('default')],
  }
}
