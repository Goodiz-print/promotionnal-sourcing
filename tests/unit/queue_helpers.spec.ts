import { test } from '@japa/runner'
import {
  buildQueueHealthReport,
  isQueueJobOverdue,
  isQueueJobStuck,
  parseQueueConcurrency,
  parseQueueNames,
  queueHealthThresholds,
  queueLimitSql,
  queueProbeOutcome,
} from '#shared/helpers/queue'
import {
  QUEUE_HEALTH_THRESHOLDS,
  type QueueHealthDbRow,
  type QueueJobTiming,
} from '#shared/types/health'
import { QUEUE_DEFAULT_CONCURRENCY, QUEUE_NAMES } from '#shared/types/queue'

test.group('parseQueueNames (QUEUE_NAMES, #333)', () => {
  test('absente ou vide : toutes les files, par ordre de priorité', ({ assert }) => {
    assert.deepEqual(parseQueueNames(undefined), [...QUEUE_NAMES])
    assert.deepEqual(parseQueueNames(''), ['critical', 'default', 'bulk'])
    assert.deepEqual(parseQueueNames(' , '), ['critical', 'default', 'bulk'])
  })

  test('garde l’ordre saisi, sans espaces ni doublons', ({ assert }) => {
    assert.deepEqual(parseQueueNames('critical, default'), ['critical', 'default'])
    assert.deepEqual(parseQueueNames('bulk'), ['bulk'])
    assert.deepEqual(parseQueueNames('default,critical,default'), ['default', 'critical'])
  })

  test('refuse une file inconnue', ({ assert }) => {
    assert.throws(() => parseQueueNames('critical,emails'), /Unknown queue\(s\): emails/)
  })
})

test.group('parseQueueConcurrency (QUEUE_CONCURRENCY, #333)', () => {
  test('absente ou vide : concurrence par défaut', ({ assert }) => {
    assert.equal(parseQueueConcurrency(undefined), QUEUE_DEFAULT_CONCURRENCY)
    assert.equal(parseQueueConcurrency(' '), QUEUE_DEFAULT_CONCURRENCY)
  })

  test('lit un entier strictement positif', ({ assert }) => {
    assert.equal(parseQueueConcurrency('10'), 10)
    assert.equal(parseQueueConcurrency(' 3 '), 3)
  })

  test('refuse zéro, un négatif, un décimal ou du texte', ({ assert }) => {
    ;['0', '-2', '2.5', 'dix'].forEach((raw) =>
      assert.throws(() => parseQueueConcurrency(raw), /positive integer/)
    )
  })
})

const NOW = new Date('2026-12-09T10:00:00.000Z')
const row = (queue: string, fields: Partial<QueueHealthDbRow> = {}): QueueHealthDbRow => ({
  queue,
  overdue: '0',
  oldest: null,
  stuck: '0',
  failed: '0',
  ...fields,
})

test.group('queueHealthThresholds (#333)', () => {
  test('critical alerte plus vite que default, bulk tolère le backlog d’un import', ({
    assert,
  }) => {
    const critical = queueHealthThresholds('critical')
    const fallback = queueHealthThresholds('default')
    const bulk = queueHealthThresholds('bulk')

    assert.isBelow(critical.pendingOverdueMs, fallback.pendingOverdueMs)
    assert.isAbove(bulk.pendingOverdueMs, fallback.pendingOverdueMs)
    // Le bail d'un job actif est renouvelé : « figé » = worker mort, même seuil partout.
    assert.equal(bulk.activeStuckMs, fallback.activeStuckMs)
  })

  test('une file inconnue prend les seuils de default', ({ assert }) => {
    assert.deepEqual(queueHealthThresholds('emails'), QUEUE_HEALTH_THRESHOLDS.default)
  })
})

test.group('buildQueueHealthReport (#333)', () => {
  test('chaque file servie figure, même vide ; les autres sont ignorées', ({ assert }) => {
    const report = buildQueueHealthReport({
      rows: [row('bulk', { overdue: '4', oldest: NOW.getTime() - 1000 })],
      now: NOW,
      queues: ['critical', 'default'],
    })

    assert.isTrue(report.ok)
    assert.deepEqual(
      report.queues.map((queue) => queue.queue),
      ['critical', 'default']
    )
    assert.equal(report.pendingOverdue, 0)
    assert.isNull(report.oldestPendingAgeMs)
    assert.equal(report.checkedAt, NOW.toISOString())
  })

  test('agrège les files et garde le plus ancien retard', ({ assert }) => {
    const report = buildQueueHealthReport({
      rows: [
        row('critical', { overdue: '2', oldest: String(NOW.getTime() - 600_000), failed: '1' }),
        row('default', { overdue: '1', oldest: NOW.getTime() - 1_200_000, stuck: '3' }),
        row('bulk', { failed: '5' }),
      ],
      now: NOW,
      queues: ['critical', 'default', 'bulk'],
    })

    assert.isFalse(report.ok)
    assert.equal(report.pendingOverdue, 3)
    assert.equal(report.stuckActive, 3)
    assert.equal(report.failedLast24h, 6)
    assert.equal(report.oldestPendingAgeMs, 1_200_000)
    assert.deepEqual(report.queues[0], {
      queue: 'critical',
      ok: false,
      pendingOverdue: 2,
      oldestPendingAgeMs: 600_000,
      stuckActive: 0,
      failedLast24h: 1,
    })
    assert.isTrue(report.queues[2].ok)
  })
})

test.group('queueProbeOutcome (#333)', () => {
  const report = (rows: QueueHealthDbRow[]) =>
    buildQueueHealthReport({ rows, now: NOW, queues: QUEUE_NAMES })

  test('toutes les files saines : ok', ({ assert }) => {
    assert.deepEqual(queueProbeOutcome(report([])), { status: 'ok', detail: null })
  })

  test('un retard sur critical ou default : down, en nommant la file', ({ assert }) => {
    assert.deepEqual(queueProbeOutcome(report([row('critical', { overdue: '3', stuck: '1' })])), {
      status: 'down',
      detail: 'critical: 3 overdue, 1 stuck',
    })
  })

  test('un retard sur bulk seul ou des jobs figés : degraded', ({ assert }) => {
    assert.deepEqual(queueProbeOutcome(report([row('bulk', { overdue: '40' })])), {
      status: 'degraded',
      detail: 'bulk: 40 overdue',
    })
    assert.deepEqual(
      queueProbeOutcome(report([row('default', { stuck: '2' }), row('bulk', { overdue: '1' })])),
      { status: 'degraded', detail: 'default: 2 stuck; bulk: 1 overdue' }
    )
  })
})

test.group('isQueueJobOverdue / isQueueJobStuck (#333)', () => {
  const now = NOW.getTime()
  const job = (fields: Partial<QueueJobTiming>): QueueJobTiming => ({
    queue: 'default',
    status: 'pending',
    dueAt: null,
    acquiredAt: null,
    ...fields,
  })

  test('le retard dépend du seuil de la file du job', ({ assert }) => {
    const tenMinutesAgo = now - 10 * 60_000
    const twoHoursAgo = now - 2 * 3_600_000

    assert.isTrue(isQueueJobOverdue(job({ queue: 'critical', dueAt: tenMinutesAgo }), now))
    assert.isFalse(isQueueJobOverdue(job({ queue: 'default', dueAt: tenMinutesAgo }), now))
    assert.isTrue(isQueueJobOverdue(job({ queue: 'default', dueAt: twoHoursAgo }), now))
    assert.isFalse(isQueueJobOverdue(job({ queue: 'bulk', dueAt: twoHoursAgo }), now))
    assert.isTrue(
      isQueueJobOverdue(job({ queue: 'emails', status: 'delayed', dueAt: twoHoursAgo }), now)
    )
  })

  test('seuls les jobs en attente datés peuvent être en retard', ({ assert }) => {
    const old = now - 24 * 3_600_000
    assert.isFalse(isQueueJobOverdue(job({ status: 'active', dueAt: old }), now))
    assert.isFalse(isQueueJobOverdue(job({ status: 'failed', dueAt: old }), now))
    assert.isFalse(isQueueJobOverdue(job({ dueAt: null }), now))
  })

  test('un job actif est figé au-delà de 30 min sans renouvellement, quelle que soit la file', ({
    assert,
  }) => {
    const fortyMinutesAgo = now - 40 * 60_000
    QUEUE_NAMES.forEach((queue) =>
      assert.isTrue(
        isQueueJobStuck(job({ queue, status: 'active', acquiredAt: fortyMinutesAgo }), now)
      )
    )
    assert.isFalse(isQueueJobStuck(job({ status: 'active', acquiredAt: now - 60_000 }), now))
    assert.isFalse(isQueueJobStuck(job({ status: 'pending', acquiredAt: fortyMinutesAgo }), now))
    assert.isFalse(isQueueJobStuck(job({ status: 'active', acquiredAt: null }), now))
  })
})

test.group('queueLimitSql (#333)', () => {
  test('donne la limite de chaque file, et celle de default pour les autres', ({ assert }) => {
    const now = NOW.getTime()
    const { sql, bindings } = queueLimitSql('pendingOverdueMs', now)

    assert.equal(
      sql,
      'case queue when ? then ?::bigint when ? then ?::bigint when ? then ?::bigint else ?::bigint end'
    )
    assert.deepEqual(bindings, [
      'critical',
      now - QUEUE_HEALTH_THRESHOLDS.critical.pendingOverdueMs,
      'default',
      now - QUEUE_HEALTH_THRESHOLDS.default.pendingOverdueMs,
      'bulk',
      now - QUEUE_HEALTH_THRESHOLDS.bulk.pendingOverdueMs,
      now - QUEUE_HEALTH_THRESHOLDS.default.pendingOverdueMs,
    ])
  })
})
