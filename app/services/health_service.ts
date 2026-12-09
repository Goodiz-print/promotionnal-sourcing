import { inject } from '@adonisjs/core'
import db from '@adonisjs/lucid/services/db'
import {
  QUEUE_PRIORITY_SCORE_MULTIPLIER,
  QUEUE_THRESHOLDS,
  type QueueHealthDbRow,
  type QueueHealthReport,
} from '#shared/types/health'
import { QUEUE_NAMES } from '#shared/types/queue'
import { buildQueueHealthReport, queueHealthThresholds } from '#shared/helpers/queue'

/**
 * Sondes de santé (#61). Accès par `db` uniquement : pas de modèle Lucid, la
 * table `queue_jobs` appartient à `@adonisjs/queue`.
 */
@inject()
export default class HealthService {
  /** Vrai si la base répond. Ne lève jamais : la sonde HTTP doit répondre 503. */
  async databaseReachable(): Promise<boolean> {
    try {
      await db.rawQuery('select 1')
      return true
    } catch {
      return false
    }
  }

  /**
   * Rapport de la queue, par file (#333). Lève si la base est injoignable (le
   * caller décide). Chaque file est jugée avec ses seuils (`QUEUE_HEALTH_THRESHOLDS`) ;
   * `queues` restreint le rapport aux files d'un worker (toutes par défaut).
   * Les horodatages de `queue_jobs` sont en millisecondes. Un job `pending` n'a
   * pas d'`execute_at` : son échéance est sa date de mise en file, dérivée du score.
   */
  async queueReport(
    now: Date = new Date(),
    queues: readonly string[] = QUEUE_NAMES
  ): Promise<QueueHealthReport> {
    const result = await db.rawQuery(QUEUE_HEALTH_SQL, queueHealthBindings(now.getTime()))
    return buildQueueHealthReport({ rows: result.rows as QueueHealthDbRow[], now, queues })
  }
}

/**
 * Limites par file passées en `values` : `overdue_before` (échéance au-delà de
 * laquelle un job en attente est en retard) et `stuck_before` (acquisition
 * au-delà de laquelle un job actif est figé). Une file absente de la table
 * prend les seuils de `default`.
 */
const QUEUE_HEALTH_SQL = `
  with limits (queue, overdue_before, stuck_before) as (
    values ${QUEUE_NAMES.map(() => '(?, ?::bigint, ?::bigint)').join(', ')}
  ),
  jobs as (
    select j.queue, j.status, j.acquired_at, j.finished_at,
           coalesce(j.execute_at, j.score % ?) as due,
           coalesce(l.overdue_before, ?) as overdue_before,
           coalesce(l.stuck_before, ?) as stuck_before
    from queue_jobs j
    left join limits l on l.queue = j.queue
  )
  select queue,
    count(*) filter (where status in ('pending', 'delayed') and due <= overdue_before) as overdue,
    min(due) filter (where status in ('pending', 'delayed') and due <= overdue_before) as oldest,
    count(*) filter (where status = 'active' and acquired_at <= stuck_before) as stuck,
    count(*) filter (where status = 'failed' and finished_at >= ?) as failed
  from jobs
  group by queue`

/**
 * Valeurs de `QUEUE_HEALTH_SQL`, dans l'ordre de ses `?`. Reste ici (et non dans
 * `shared/helpers/`) : indissociable de la requête ci-dessus, dont elle suit les
 * paramètres un à un ; le calcul métier (seuils, rapport) est dans les helpers.
 */
function queueHealthBindings(nowMs: number): (string | number)[] {
  const limits = QUEUE_NAMES.flatMap((queue) => {
    const thresholds = queueHealthThresholds(queue)
    return [queue, nowMs - thresholds.pendingOverdueMs, nowMs - thresholds.activeStuckMs]
  })
  const fallback = queueHealthThresholds('default')
  return [
    ...limits,
    QUEUE_PRIORITY_SCORE_MULTIPLIER,
    nowMs - fallback.pendingOverdueMs,
    nowMs - fallback.activeStuckMs,
    nowMs - QUEUE_THRESHOLDS.failedWindowMs,
  ]
}
