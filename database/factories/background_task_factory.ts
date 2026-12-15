import { DateTime } from 'luxon'
import factory from '@adonisjs/lucid/factories'
import BackgroundTask from '#models/background_task'

/**
 * Rattrapage des traductions en attente. `userId` est à fournir par l'appelant.
 */
export const BackgroundTaskFactory = factory
  .define(BackgroundTask, () => ({
    kind: 'translation_backfill' as const,
    status: 'pending' as const,
    params: { entity: null },
    total: null,
    processed: 0,
    failedCount: 0,
    enqueueDone: false,
    error: null,
  }))
  .state('running', (task) => {
    task.status = 'running'
    task.startedAt = DateTime.now()
  })
  .state('succeeded', (task) => {
    task.status = 'succeeded'
    task.startedAt = DateTime.now().minus({ minutes: 2 })
    task.finishedAt = DateTime.now()
  })
  .state('failed', (task) => {
    task.status = 'failed'
    task.error = 'Queue unavailable'
    task.startedAt = DateTime.now().minus({ minutes: 2 })
    task.finishedAt = DateTime.now()
  })
  .build()
