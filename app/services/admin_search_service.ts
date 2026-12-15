import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import searchConfig from '#config/search'
import SearchRunJob from '#jobs/search_run_job'
import AdminAuditService from '#services/admin_audit_service'
import BackgroundTaskService from '#services/background_task_service'
import ProductIndexService from '#services/product_index_service'
import SearchEngine from '#services/search/search_engine'
import SearchEvaluationService from '#services/search/search_evaluation_service'
import {
  SEARCH_DRIFT_SAMPLE,
  SEARCH_ERROR_MAX_LENGTH,
  SEARCH_PROBE_TIMEOUT_MS,
  SEARCH_RUN_HISTORY,
  SEARCH_RUN_STALE_MS,
  SEARCH_SUPPLIER_OPTIONS_MAX,
  type AdminSearchDrift,
  type AdminSearchDriftFailure,
  type AdminSearchRuns,
  type AdminSearchSupplierOption,
  type AdminSearchRun,
  type AdminSearchRunDbRow,
  type AdminSearchStatus,
  type SearchEvaluationSummary,
  type SearchRequestResult,
  type SearchRunKind,
  type SearchRunStatus,
} from '#shared/types/admin_search'
import type { AdminActionContext } from '#shared/types/admin_audit'
import { progressPercent } from '#shared/helpers/progress'
import type { SearchEvaluationReport } from '#shared/types/search'
import { SEARCH_RUN_TASK_KINDS } from '#shared/types/background_task'

/** Verrou applicatif : deux clics simultanés ne mettent en file qu'une seule opération. */
const REQUEST_LOCK_KEY = 1_770_176

const RUN_COLUMNS = [
  'id',
  'kind',
  'status',
  'supplier_id',
  'supplier_name',
  'processed',
  'total',
  'result',
  'error',
  'requested_by_email',
  'created_at',
  'started_at',
  'finished_at',
] as const

const iso = (value: Date | string | null): string | null =>
  value === null ? null : new Date(value).toISOString()
const truncate = (message: string) => message.slice(0, SEARCH_ERROR_MAX_LENGTH)

/** Rejette si `promise` ne répond pas à temps : un moteur muet ne doit pas figer l'écran. */
async function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Meilisearch did not answer within ${ms} ms`)), ms)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * État de la recherche vu du back-office (#176) : moteur actif ou inerte, santé,
 * documents et tâches de Meilisearch, écart avec PostgreSQL, réindexation et
 * évaluation de pertinence lancées par la queue (`SearchRunJob`) avec suivi
 * d'avancement dans `search_runs`.
 *
 * Importe `ProductIndexService` (donc le modèle `Product`) : ce service n'est
 * jamais importé par un module de job, qui le résout dans `execute()`.
 */
@inject()
export default class AdminSearchService {
  constructor(
    private audit: AdminAuditService,
    private engine: SearchEngine,
    private index: ProductIndexService,
    private evaluation: SearchEvaluationService,
    private tasks: BackgroundTaskService
  ) {}

  /** Historique des deux types d'opération et leur état d'occupation. */
  async runs(): Promise<AdminSearchRuns> {
    const [reindex, evaluation] = await Promise.all([
      this.runsOf('reindex'),
      this.runsOf('evaluation'),
    ])
    const busy = (list: AdminSearchRun[]) =>
      list.some((run) => (run.status === 'pending' || run.status === 'running') && !run.stale)
    return { reindex, evaluation, busy: { reindex: busy(reindex), evaluation: busy(evaluation) } }
  }

  /** Fournisseurs proposés pour une réindexation ciblée, par nom. */
  async suppliers(): Promise<AdminSearchSupplierOption[]> {
    const rows: { id: number; name: string | null }[] = await db
      .from('suppliers')
      .leftJoin('organizations', 'organizations.id', 'suppliers.organization_id')
      .select('suppliers.id as id', 'organizations.name as name')
      .orderByRaw('organizations.name asc nulls last, suppliers.id asc')
      .limit(SEARCH_SUPPLIER_OPTIONS_MAX)
    return rows.map((row) => ({ id: row.id, name: row.name ?? `#${row.id}` }))
  }

  async status(): Promise<AdminSearchStatus> {
    const { embedder } = searchConfig
    const base = {
      index: searchConfig.index,
      embedder: { enabled: embedder.enabled, provider: embedder.provider, model: embedder.model },
      semanticRatio: searchConfig.semanticRatio,
      info: null,
      error: null,
    }
    if (!this.engine.enabled) return { ...base, state: 'disabled' }

    try {
      const info = await within(this.engine.inspect(), SEARCH_PROBE_TIMEOUT_MS)
      return { ...base, state: 'ready', info }
    } catch (error) {
      logger.warn({ err: error }, 'search engine unreachable')
      return { ...base, state: 'unreachable', error: truncate((error as Error).message) }
    }
  }

  /**
   * Écart entre ce que PostgreSQL veut dans l'index (produits visibles) et ce
   * que l'index contient. Une panne ou un moteur inerte est dite, pas masquée.
   *
   * Les deux ensembles d'identifiants sont tenus en mémoire (des entiers : une
   * dizaine de Mo pour un million de produits) ; au-delà, comparer par fenêtres
   * d'identifiants. Le calcul est lancé à la demande, jamais au chargement.
   */
  async drift(): Promise<AdminSearchDrift | AdminSearchDriftFailure> {
    if (!this.engine.enabled) return { unavailable: 'disabled' }

    try {
      const expected = new Set<number>()
      for await (const ids of this.index.visibleProductIds()) for (const id of ids) expected.add(id)
      const indexed = new Set<number>()
      for await (const ids of this.engine.documentIds()) for (const id of ids) indexed.add(id)

      const missing = [...expected].filter((id) => !indexed.has(id))
      const extra = [...indexed].filter((id) => !expected.has(id))
      return {
        expected: expected.size,
        indexed: indexed.size,
        missing: missing.slice(0, SEARCH_DRIFT_SAMPLE),
        missingCount: missing.length,
        extra: extra.slice(0, SEARCH_DRIFT_SAMPLE),
        extraCount: extra.length,
        checkedAt: new Date().toISOString(),
      }
    } catch (error) {
      logger.warn({ err: error }, 'search drift check failed')
      return { unavailable: 'failed' }
    }
  }

  /** Réindexation complète (`supplierId` absent) ou d'un seul fournisseur. */
  async requestReindex(
    supplierId: number | null,
    context: AdminActionContext
  ): Promise<SearchRequestResult> {
    if (!this.engine.enabled) return 'disabled'
    return this.enqueue('reindex', supplierId, context)
  }

  async requestEvaluation(context: AdminActionContext): Promise<SearchRequestResult> {
    if (!this.engine.enabled) return 'disabled'
    return this.enqueue('evaluation', null, context)
  }

  /**
   * Exécution d'une opération demandée (appelée par `SearchRunJob`). Sans effet
   * si elle n'est plus `pending` (rejeu du job). Une erreur est conservée sur
   * l'opération, sans être propagée : l'admin relance depuis l'écran.
   */
  async execute(runId: number, taskId?: number): Promise<void> {
    const claimed = await db
      .from('search_runs')
      .where('id', runId)
      .where('status', 'pending')
      .update({ status: 'running', started_at: new Date() })
    if (!claimed) return

    if (taskId) await this.tasks.markRunning(taskId)

    const run = await db.from('search_runs').where('id', runId).first()
    try {
      if (run.kind === 'reindex') await this.executeReindex(runId, run.supplier_id, taskId)
      else await this.executeEvaluation(runId, taskId)
    } catch (error) {
      logger.error({ err: error, runId, taskId }, 'search run failed')
      await db
        .from('search_runs')
        .where('id', runId)
        .update({
          status: 'failed',
          error: truncate((error as Error).message),
          finished_at: new Date(),
        })
      if (taskId) await this.tasks.fail(taskId, (error as Error).message)
    }
  }

  private async executeReindex(runId: number, supplierId: number | null, taskId?: number) {
    const total = await this.index.countProducts(supplierId ?? undefined)
    await db.from('search_runs').where('id', runId).update({ total })
    if (taskId) await this.tasks.progress(taskId, { total })

    const progress = async (scanned: number) => {
      await db.from('search_runs').where('id', runId).update({ processed: scanned })
      if (taskId) await this.tasks.progress(taskId, { processed: scanned })
    }
    let indexed: number
    if (supplierId === null) {
      indexed = await this.index.reindexAll(progress)
    } else {
      const result = await this.index.syncSupplier(supplierId, progress)
      indexed = result.indexed
    }

    await db
      .from('search_runs')
      .where('id', runId)
      .update({
        status: 'completed',
        processed: total,
        result: JSON.stringify({ indexed }),
        finished_at: new Date(),
      })
    if (taskId) await this.tasks.succeed(taskId)
  }

  private async executeEvaluation(runId: number, taskId?: number) {
    const report = await this.evaluation.evaluate()
    await db
      .from('search_runs')
      .where('id', runId)
      .update({
        status: 'completed',
        result: JSON.stringify(AdminSearchService.summarize(report)),
        finished_at: new Date(),
      })
    if (taskId) await this.tasks.succeed(taskId)
  }

  /** Rapport conservé : les totaux et les requêtes en échec, pas le détail des réussies. */
  static summarize(report: SearchEvaluationReport): SearchEvaluationSummary {
    const { results, ...totals } = report
    return {
      ...totals,
      failures: results
        .filter((result) => result.status === 'failed')
        .map((result) => ({
          id: result.id,
          query: result.query,
          missing: result.missing,
          unexpected: result.unexpected,
        })),
    }
  }

  private async enqueue(
    kind: SearchRunKind,
    supplierId: number | null,
    context: AdminActionContext
  ): Promise<SearchRequestResult> {
    const outcome = await db.transaction(async (trx) => {
      await trx.rawQuery('select pg_advisory_xact_lock(?)', [REQUEST_LOCK_KEY])

      // Opérations perdues (worker tué en route) : fermées, elles ne bloquent plus.
      const cutoff = new Date(Date.now() - SEARCH_RUN_STALE_MS)
      await trx
        .from('search_runs')
        .where('kind', kind)
        .whereIn('status', ['pending', 'running'])
        .where('created_at', '<=', cutoff)
        .update({ status: 'failed', error: 'Interrupted: worker lost', finished_at: new Date() })

      const busy = await trx
        .from('search_runs')
        .where('kind', kind)
        .whereIn('status', ['pending', 'running'])
        .select('id')
        .first()
      if (busy) return { result: 'busy' as const }

      const supplier = await this.supplierOf(trx, supplierId)
      if (!supplier) return { result: 'unknown_supplier' as const }
      const supplierName = supplier.name

      const [created] = await trx
        .table('search_runs')
        .insert({
          kind,
          status: 'pending',
          supplier_id: supplierId,
          supplier_name: supplierName,
          requested_by_id: context.actor?.id ?? null,
          requested_by_email: context.actor?.email ?? null,
          created_at: new Date(),
        })
        .returning('id')

      await this.audit.record(
        {
          action: kind === 'reindex' ? 'search.reindex_requested' : 'search.evaluation_requested',
          targetType: 'search_run',
          targetId: created.id,
          changes: { after: { kind, supplierId } },
        },
        { ...context, client: trx }
      )

      const taskId = await this.tasks.startForActor(
        context.actor,
        { kind: SEARCH_RUN_TASK_KINDS[kind], params: { runId: created.id, supplierName } },
        trx
      )
      return { result: 'queued' as const, runId: created.id as number, taskId }
    })
    if (outcome.result !== 'queued') return outcome.result

    // Après le commit : le worker doit trouver la ligne.
    return this.dispatchRun(outcome.runId, outcome.taskId)
  }

  /**
   * Nom du fournisseur ciblé (porté par son organisation, rattachement facultatif) ;
   * `{ name: null }` sans fournisseur, `null` si le fournisseur n'existe pas.
   */
  private async supplierOf(
    trx: TransactionClientContract,
    supplierId: number | null
  ): Promise<{ name: string | null } | null> {
    if (supplierId === null) return { name: null }
    const supplier = await trx
      .from('suppliers')
      .leftJoin('organizations', 'organizations.id', 'suppliers.organization_id')
      .where('suppliers.id', supplierId)
      .select('organizations.name as name')
      .first()
    return supplier ? { name: supplier.name } : null
  }

  /** Met l'opération en file ; si la queue refuse, l'opération et sa tâche sont closes en échec. */
  private async dispatchRun(runId: number, taskId: number | null): Promise<SearchRequestResult> {
    try {
      await SearchRunJob.dispatch({ runId, taskId: taskId ?? undefined })
    } catch (error) {
      logger.error({ err: error, runId, taskId }, 'failed to queue search run')
      await db
        .from('search_runs')
        .where('id', runId)
        .update({ status: 'failed', error: 'Queue unavailable', finished_at: new Date() })
      if (taskId) await this.tasks.fail(taskId, 'Queue unavailable')
      return 'queue_failed'
    }
    return 'queued'
  }

  private async runsOf(kind: SearchRunKind): Promise<AdminSearchRun[]> {
    const rows: AdminSearchRunDbRow[] = await db
      .from('search_runs')
      .where('kind', kind)
      .orderBy('id', 'desc')
      .limit(SEARCH_RUN_HISTORY)
      .select(...RUN_COLUMNS)
    return rows.map((row) => AdminSearchService.present(row))
  }

  static present(row: AdminSearchRunDbRow): AdminSearchRun {
    const kind = row.kind as SearchRunKind
    const result = (typeof row.result === 'string' ? JSON.parse(row.result) : row.result) as Record<
      string,
      unknown
    > | null
    return {
      id: row.id,
      kind,
      status: row.status as SearchRunStatus,
      supplierId: row.supplier_id,
      supplierName: row.supplier_name,
      processed: row.processed,
      total: row.total,
      progress: progressPercent(row.processed, row.total),
      evaluation: kind === 'evaluation' ? (result as SearchEvaluationSummary | null) : null,
      indexed: kind === 'reindex' && result ? Number(result.indexed ?? 0) : null,
      stale:
        (row.status === 'pending' || row.status === 'running') &&
        Date.now() - new Date(row.created_at).getTime() >= SEARCH_RUN_STALE_MS,
      error: row.error,
      requestedBy: row.requested_by_email,
      createdAt: iso(row.created_at)!,
      startedAt: iso(row.started_at),
      finishedAt: iso(row.finished_at),
    }
  }
}
