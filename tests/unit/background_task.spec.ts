import { test } from '@japa/runner'
import {
  clampRotationIndex,
  formatTaskProgress,
  hasActiveTask,
  isTaskActive,
  mergeTaskEvent,
  taskDoneRemainingMs,
  taskSubject,
  taskTransitionToasts,
  isTaskVisible,
  nextRotationIndex,
  taskOutcome,
  taskProgressPercent,
  taskRouteOf,
  taskTransitionToast,
  toBackgroundTaskRow,
  truncateTaskError,
} from '#shared/helpers/background_task'
import {
  BACKGROUND_TASK_DONE_VISIBLE_MS,
  BACKGROUND_TASK_ERROR_MAX_LENGTH,
  type BackgroundTaskDbRow,
  type BackgroundTaskView,
} from '#shared/types/background_task'

const NOW = new Date('2026-12-15T10:00:00.000Z')
const ago = (ms: number) => new Date(NOW.getTime() - ms)

test.group('background_task — avancement', () => {
  test('total inconnu : barre indéterminée', ({ assert }) => {
    assert.isNull(taskProgressPercent({ total: null, processed: 4, failedCount: 0 }))
  })

  test('compte les éléments traités et en échec, arrondi vers le bas', ({ assert }) => {
    assert.equal(taskProgressPercent({ total: 3, processed: 1, failedCount: 0 }), 33)
    assert.equal(taskProgressPercent({ total: 4, processed: 1, failedCount: 1 }), 50)
  })

  test('borné entre 0 et 100 ; un total nul vaut 100 %', ({ assert }) => {
    assert.equal(taskProgressPercent({ total: 2, processed: 5, failedCount: 0 }), 100)
    assert.equal(taskProgressPercent({ total: 0, processed: 0, failedCount: 0 }), 100)
  })
})

test.group('background_task — visibilité', () => {
  test('une tâche active est toujours visible', ({ assert }) => {
    assert.isTrue(isTaskActive('pending'))
    assert.isTrue(isTaskActive('running'))
    assert.isFalse(isTaskActive('succeeded'))
    const task = { status: 'running' as const, finishedAt: null, dismissedAt: null }
    assert.isTrue(isTaskVisible(task, NOW))
  })

  test('une réussite reste visible quelques secondes seulement', ({ assert }) => {
    const recent = { status: 'succeeded' as const, finishedAt: ago(1000), dismissedAt: null }
    const old = {
      status: 'succeeded' as const,
      finishedAt: ago(BACKGROUND_TASK_DONE_VISIBLE_MS),
      dismissedAt: null,
    }
    assert.isTrue(isTaskVisible(recent, NOW))
    assert.isFalse(isTaskVisible(old, NOW))
    assert.isFalse(isTaskVisible({ ...recent, finishedAt: null }, NOW))
  })

  test('un échec reste visible jusqu’à sa fermeture', ({ assert }) => {
    const failed = { status: 'failed' as const, finishedAt: ago(3_600_000), dismissedAt: null }
    assert.isTrue(isTaskVisible(failed, NOW))
    assert.isFalse(isTaskVisible({ ...failed, dismissedAt: NOW }, NOW))
  })
})

test.group('background_task — issue d’une tâche à éléments', () => {
  const counters = { total: 3, processed: 0, failedCount: 0, enqueueDone: true }

  test('en cours tant que la mise en file n’est pas finie', ({ assert }) => {
    assert.equal(taskOutcome({ ...counters, processed: 3, enqueueDone: false }), 'running')
    assert.equal(taskOutcome({ ...counters, total: null }), 'running')
  })

  test('en cours tant qu’il reste des éléments', ({ assert }) => {
    assert.equal(taskOutcome({ ...counters, processed: 2 }), 'running')
  })

  test('réussie dès qu’un élément a abouti, en échec si tous ont échoué', ({ assert }) => {
    assert.equal(taskOutcome({ ...counters, processed: 2, failedCount: 1 }), 'succeeded')
    assert.equal(taskOutcome({ ...counters, failedCount: 3 }), 'failed')
  })

  test('rien à faire : réussie', ({ assert }) => {
    assert.equal(taskOutcome({ ...counters, total: 0 }), 'succeeded')
  })
})

test.group('background_task — divers', () => {
  test('route de l’écran de chaque type', ({ assert }) => {
    assert.equal(taskRouteOf('translation_backfill'), 'admin.ai.index')
    assert.equal(taskRouteOf('import'), 'admin.imports.index')
    assert.equal(taskRouteOf('search_reindex'), 'admin.search.index')
    assert.equal(taskRouteOf('search_evaluation'), 'admin.search.index')
    assert.equal(taskRouteOf('announcement'), 'admin.announcements.index')
  })

  test('tronque un motif d’échec trop long', ({ assert }) => {
    assert.equal(truncateTaskError('boom'), 'boom')
    const long = truncateTaskError('x'.repeat(BACKGROUND_TASK_ERROR_MAX_LENGTH + 10))
    assert.lengthOf(long, BACKGROUND_TASK_ERROR_MAX_LENGTH)
    assert.isTrue(long.endsWith('…'))
  })

  test('toast seulement au passage d’un état actif à un état final', ({ assert }) => {
    assert.equal(taskTransitionToast('running', 'succeeded'), 'succeeded')
    assert.equal(taskTransitionToast('pending', 'failed'), 'failed')
    assert.isNull(taskTransitionToast('running', 'running'))
    assert.isNull(taskTransitionToast('succeeded', 'succeeded'))
    // Tâche découverte déjà finie (chargement de page) : pas de toast.
    assert.isNull(taskTransitionToast(undefined, 'succeeded'))
  })

  test('rotation circulaire dans les deux sens', ({ assert }) => {
    assert.equal(nextRotationIndex(0, 3), 1)
    assert.equal(nextRotationIndex(2, 3), 0)
    assert.equal(nextRotationIndex(0, 3, -1), 2)
    assert.equal(nextRotationIndex(5, 0), 0)
  })

  test('convertit une ligne SQL, `params` en texte ou en objet', ({ assert }) => {
    const row: BackgroundTaskDbRow = {
      id: 1,
      user_id: 2,
      kind: 'import',
      status: 'running',
      params: '{"importJobId":9}',
      total: 10,
      processed: 3,
      failed_count: 1,
      enqueue_done: false,
      error: null,
      started_at: NOW,
      finished_at: null,
      dismissed_at: null,
      created_at: NOW,
    }
    assert.deepEqual(toBackgroundTaskRow(row), {
      id: 1,
      userId: 2,
      kind: 'import',
      status: 'running',
      params: { importJobId: 9 },
      total: 10,
      processed: 3,
      failedCount: 1,
      enqueueDone: false,
      error: null,
      startedAt: NOW,
      finishedAt: null,
      dismissedAt: null,
      createdAt: NOW,
    })
    assert.deepEqual(toBackgroundTaskRow({ ...row, params: { runId: 4 } }).params, { runId: 4 })
  })
})

function view(overrides: Partial<BackgroundTaskView> = {}): BackgroundTaskView {
  return {
    id: 1,
    kind: 'translation_backfill',
    status: 'running',
    processed: 0,
    total: null,
    failedCount: 0,
    percent: null,
    label: { entity: null, supplierName: null, title: null },
    href: '/fr/admin/ai',
    error: null,
    finishedAt: null,
    ...overrides,
  }
}

test.group('background_task — bandeau côté client', () => {
  test('ramène l’index de rotation dans la liste', ({ assert }) => {
    assert.equal(clampRotationIndex(4, 2), 1)
    assert.equal(clampRotationIndex(-1, 2), 0)
    assert.equal(clampRotationIndex(1, 3), 1)
    assert.equal(clampRotationIndex(3, 0), 0)
  })

  test('détecte une tâche encore active', ({ assert }) => {
    assert.isTrue(hasActiveTask([view({ status: 'succeeded' }), view({ status: 'pending' })]))
    assert.isFalse(hasActiveTask([view({ status: 'failed' }), view({ status: 'succeeded' })]))
    assert.isFalse(hasActiveTask([]))
  })

  test('fusionne un événement temps réel et recalcule le pourcentage', ({ assert }) => {
    const other = view({ id: 2 })
    const merged = mergeTaskEvent([view(), other], {
      type: 'task.updated',
      taskId: 1,
      status: 'running',
      processed: 3,
      total: 4,
      failedCount: 1,
    })
    assert.deepInclude(merged[0], { processed: 3, total: 4, failedCount: 1, percent: 100 })
    assert.strictEqual(merged[1], other)
  })

  test('un événement d’une tâche inconnue laisse la liste inchangée', ({ assert }) => {
    const tasks = [view()]
    const event = {
      type: 'task.updated' as const,
      taskId: 99,
      status: 'succeeded' as const,
      processed: 1,
      total: 1,
      failedCount: 0,
    }
    assert.deepEqual(mergeTaskEvent(tasks, event), tasks)
  })

  test('toasts aux seuls passages d’un état actif à un état final', ({ assert }) => {
    const previous = [view({ id: 1 }), view({ id: 2 }), view({ id: 3, status: 'failed' })]
    const next = [
      view({ id: 1, status: 'succeeded' }),
      view({ id: 2, status: 'running' }),
      view({ id: 3, status: 'failed' }),
      view({ id: 4, status: 'failed' }),
    ]
    const toasts = taskTransitionToasts(previous, next)
    assert.deepEqual(
      toasts.map(({ task, toast }) => [task.id, toast]),
      [[1, 'succeeded']]
    )
  })

  test('délai restant avant de retirer une réussite', ({ assert }) => {
    assert.isNull(taskDoneRemainingMs(view({ status: 'running' }), NOW))
    assert.equal(
      taskDoneRemainingMs(view({ status: 'succeeded' }), NOW),
      BACKGROUND_TASK_DONE_VISIBLE_MS
    )
    const finishedAt = ago(4000).toISOString()
    assert.equal(
      taskDoneRemainingMs(view({ status: 'succeeded', finishedAt }), NOW),
      BACKGROUND_TASK_DONE_VISIBLE_MS - 4000
    )
    const old = ago(BACKGROUND_TASK_DONE_VISIBLE_MS * 3).toISOString()
    assert.equal(taskDoneRemainingMs(view({ status: 'succeeded', finishedAt: old }), NOW), 0)
  })

  test('avancement lisible, séparateur de milliers de la langue', ({ assert }) => {
    const progress = formatTaskProgress({ processed: 410, failedCount: 2, total: 1834 }, 'en')
    assert.equal(progress, '412 / 1,834')
    assert.equal(formatTaskProgress({ processed: 5, failedCount: 0, total: null }, 'en'), '5')
    assert.isNull(formatTaskProgress({ processed: 0, failedCount: 0, total: null }, 'en'))
  })

  test('précisions du libellé dans l’ordre, vides ignorées', ({ assert }) => {
    const label = { entity: 'product' as const, supplierName: 'Midocean', title: ' ' }
    assert.equal(taskSubject(label, 'Produit'), 'Produit · Midocean')
    assert.isNull(taskSubject({ entity: null, supplierName: null, title: null }, null))
  })
})
