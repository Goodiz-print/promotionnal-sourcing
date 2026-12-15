import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import { UserFactory } from '#database/factories/user_factory'
import { BackgroundTaskFactory } from '#database/factories/background_task_factory'
import BackgroundTask from '#models/background_task'
import BackgroundTaskService from '#services/background_task_service'
import TaskEventPublisher, { type TaskUpdatedEvent } from '#services/realtime/task_event_publisher'
import { BackgroundTaskNotFoundException } from '#exceptions/background_task_errors'
import { useDatabase } from '#tests/utils/setup'
import { BACKGROUND_TASK_DONE_VISIBLE_MS } from '#shared/types/background_task'

/** Faux diffuseur : retient les événements au lieu de parler à Transmit. */
class RecordingPublisher extends TaskEventPublisher {
  events: Array<{ userId: number; event: TaskUpdatedEvent }> = []
  publish(userId: number, event: TaskUpdatedEvent) {
    this.events.push({ userId, event })
  }
}

async function makeService() {
  const publisher = new RecordingPublisher()
  app.container.swap(TaskEventPublisher, () => publisher)
  const service = await app.container.make(BackgroundTaskService)
  return { service, publisher }
}

test.group('BackgroundTaskService', (group) => {
  useDatabase(group)
  group.each.teardown(() => app.container.restore(TaskEventPublisher))

  test('start crée une tâche en attente, dans la transaction donnée', async ({ assert }) => {
    const { service } = await makeService()
    const user = await UserFactory.apply('platformAdmin').create()

    const id = await db.transaction((trx) =>
      service.start({ userId: user.id, kind: 'import', params: { importJobId: 3 } }, trx)
    )

    const task = await BackgroundTask.findOrFail(id)
    assert.equal(task.userId, user.id)
    assert.equal(task.kind, 'import')
    assert.equal(task.status, 'pending')
    assert.deepEqual(task.params, { importJobId: 3 })
    assert.isNull(task.total)
  })

  test('start sans transaction écrit directement', async ({ assert }) => {
    const { service } = await makeService()
    const user = await UserFactory.apply('platformAdmin').create()
    const id = await service.start({ userId: user.id, kind: 'search_reindex' })
    const task = await BackgroundTask.findOrFail(id)
    assert.deepEqual(task.params, {})
  })

  test('markRunning, progress puis succeed : état écrit et diffusé', async ({ assert }) => {
    const { service, publisher } = await makeService()
    const user = await UserFactory.apply('platformAdmin').create()
    const task = await BackgroundTaskFactory.merge({ userId: user.id }).create()

    await service.markRunning(task.id)
    await service.progress(task.id, { processed: 40, total: 100 })
    await service.progress(task.id, {})
    await service.succeed(task.id)

    await task.refresh()
    assert.equal(task.status, 'succeeded')
    assert.equal(task.processed, 40)
    assert.equal(task.total, 100)
    assert.isNotNull(task.startedAt)
    assert.isNotNull(task.finishedAt)
    assert.deepEqual(
      publisher.events.map(({ event }) => event.status),
      ['running', 'running', 'succeeded']
    )
    assert.isTrue(publisher.events.every(({ userId }) => userId === user.id))
  })

  test('fail garde le motif, tronqué', async ({ assert }) => {
    const { service } = await makeService()
    const user = await UserFactory.apply('platformAdmin').create()
    const task = await BackgroundTaskFactory.merge({ userId: user.id }).apply('running').create()

    await service.fail(task.id, 'x'.repeat(2000))

    await task.refresh()
    assert.equal(task.status, 'failed')
    assert.lengthOf(task.error!, 1000)
  })

  test('une tâche close ne change plus (rejeu d’un job)', async ({ assert }) => {
    const { service, publisher } = await makeService()
    const user = await UserFactory.apply('platformAdmin').create()
    const task = await BackgroundTaskFactory.merge({ userId: user.id }).apply('succeeded').create()

    await service.fail(task.id, 'late failure')
    await service.markRunning(task.id)
    await service.incrementProcessed(task.id)

    await task.refresh()
    assert.equal(task.status, 'succeeded')
    assert.equal(task.processed, 0)
    assert.lengthOf(publisher.events, 0)
  })

  test('tâche à éléments : close à son dernier élément, une fois la mise en file finie', async ({
    assert,
  }) => {
    const { service } = await makeService()
    const user = await UserFactory.apply('platformAdmin').create()
    const task = await BackgroundTaskFactory.merge({ userId: user.id }).create()

    // Des traductions finissent avant la fin de la mise en file.
    await service.incrementProcessed(task.id)
    await service.incrementProcessed(task.id, { failed: true })
    await task.refresh()
    assert.equal(task.status, 'pending')

    await service.setTotal(task.id, 3)
    await task.refresh()
    assert.equal(task.status, 'running')
    assert.isTrue(task.enqueueDone)

    await service.incrementProcessed(task.id)
    await task.refresh()
    assert.equal(task.status, 'succeeded')
    assert.equal(task.processed, 2)
    assert.equal(task.failedCount, 1)
  })

  test('setTotal clôt aussitôt une tâche sans rien à faire, ou déjà traitée', async ({
    assert,
  }) => {
    const { service } = await makeService()
    const user = await UserFactory.apply('platformAdmin').create()
    const empty = await BackgroundTaskFactory.merge({ userId: user.id }).create()
    const done = await BackgroundTaskFactory.merge({ userId: user.id, processed: 2 }).create()

    await service.setTotal(empty.id, 0)
    await service.setTotal(done.id, 2)

    await empty.refresh()
    await done.refresh()
    assert.equal(empty.status, 'succeeded')
    assert.equal(done.status, 'succeeded')
  })

  test('tous les éléments en échec : tâche en échec', async ({ assert }) => {
    const { service } = await makeService()
    const user = await UserFactory.apply('platformAdmin').create()
    const task = await BackgroundTaskFactory.merge({ userId: user.id }).create()

    await service.setTotal(task.id, 2)
    await service.incrementProcessed(task.id, { failed: true })
    await service.incrementProcessed(task.id, { failed: true })

    await task.refresh()
    assert.equal(task.status, 'failed')
    assert.equal(task.failedCount, 2)
    assert.isNotNull(task.error)
  })

  test('visibleFor : tâches de l’utilisateur, actives, réussites récentes, échecs ouverts', async ({
    assert,
  }) => {
    const { service } = await makeService()
    const user = await UserFactory.apply('platformAdmin').create()
    const other = await UserFactory.apply('platformAdmin').create()
    const old = DateTime.now().minus({ milliseconds: BACKGROUND_TASK_DONE_VISIBLE_MS + 5000 })

    const running = await BackgroundTaskFactory.merge({ userId: user.id }).apply('running').create()
    const recent = await BackgroundTaskFactory.merge({ userId: user.id })
      .apply('succeeded')
      .create()
    const failed = await BackgroundTaskFactory.merge({ userId: user.id }).apply('failed').create()
    // L'état `succeeded` fixe `finishedAt` : on le recule après coup.
    const stale = await BackgroundTaskFactory.merge({ userId: user.id }).apply('succeeded').create()
    await stale.merge({ finishedAt: old }).save()
    await BackgroundTaskFactory.merge({ userId: user.id, dismissedAt: DateTime.now() })
      .apply('failed')
      .create()
    await BackgroundTaskFactory.merge({ userId: other.id }).apply('running').create()

    const visible = await service.visibleFor(user.id)

    assert.sameMembers(
      visible.map((task) => task.id),
      [running.id, recent.id, failed.id]
    )
    assert.isTrue(visible.every((task) => task.userId === user.id))
  })

  test('dismiss ferme un échec ; sans effet sur une tâche active', async ({ assert }) => {
    const { service } = await makeService()
    const user = await UserFactory.apply('platformAdmin').create()
    const failed = await BackgroundTaskFactory.merge({ userId: user.id }).apply('failed').create()
    const running = await BackgroundTaskFactory.merge({ userId: user.id }).apply('running').create()

    await service.dismiss(user.id, failed.id)
    await service.dismiss(user.id, running.id)

    await failed.refresh()
    await running.refresh()
    assert.isNotNull(failed.dismissedAt)
    assert.isNull(running.dismissedAt)
  })

  test('dismiss refuse la tâche d’un autre utilisateur', async ({ assert }) => {
    const { service } = await makeService()
    const user = await UserFactory.apply('platformAdmin').create()
    const other = await UserFactory.apply('platformAdmin').create()
    const task = await BackgroundTaskFactory.merge({ userId: other.id }).apply('failed').create()

    await assert.rejects(() => service.dismiss(user.id, task.id), BackgroundTaskNotFoundException)
    await task.refresh()
    assert.isNull(task.dismissedAt)
  })

  test('un échec de diffusion ne casse pas l’écriture', async ({ assert }) => {
    const user = await UserFactory.apply('platformAdmin').create()
    const task = await BackgroundTaskFactory.merge({ userId: user.id }).create()
    class BrokenPublisher extends TaskEventPublisher {
      publish(): void {
        throw new Error('transmit down')
      }
    }
    app.container.swap(TaskEventPublisher, () => new BrokenPublisher())
    const service = await app.container.make(BackgroundTaskService)

    await service.markRunning(task.id)

    await task.refresh()
    assert.equal(task.status, 'running')
  })
})
