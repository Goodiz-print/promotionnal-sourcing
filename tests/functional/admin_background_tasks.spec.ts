import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import { BackgroundTaskFactory } from '#database/factories/background_task_factory'
import { useDatabase } from '#tests/utils/setup'
import type { BackgroundTaskView } from '#shared/types/background_task'

/**
 * Bandeau des tâches de fond : prop partagée `backgroundTasks` (tâches de
 * l'utilisateur, équipe du back-office seulement) et fermeture d'un échec.
 */
function dismiss(client: any, user: unknown, id: number) {
  return client
    .post(`/fr/admin/background-tasks/${id}/dismiss`)
    .redirects(0)
    .withCsrfToken()
    .header('Accept', 'application/json')
    .loginAs(user)
}

test.group('Tâches de fond — prop partagée', (group) => {
  useDatabase(group)

  test('l’équipe voit ses propres tâches, pas celles des autres', async ({ client, assert }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    const other = await UserFactory.apply('platformAdmin').create()
    const mine = await BackgroundTaskFactory.merge({ userId: admin.id }).apply('running').create()
    await BackgroundTaskFactory.merge({ userId: other.id }).apply('running').create()

    const response = await client.get('/fr/admin').withInertia().loginAs(admin)

    response.assertStatus(200)
    const tasks = response.inertiaProps.backgroundTasks as BackgroundTaskView[]
    assert.deepEqual(
      tasks.map((task) => task.id),
      [mine.id]
    )
    assert.equal(tasks[0].href, '/fr/admin/ai')
  })

  test('vide hors équipe du back-office', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await BackgroundTaskFactory.merge({ userId: user.id }).apply('running').create()

    const response = await client.get('/fr').withInertia().loginAs(user)

    assert.deepEqual(response.inertiaProps.backgroundTasks, [])
  })

  test('relue seule par un rechargement partiel', async ({ client, assert }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    await BackgroundTaskFactory.merge({ userId: admin.id }).apply('running').create()

    const response = await client
      .get('/fr/admin')
      .withInertia()
      .withInertiaPartialReload('admin/dashboard', ['backgroundTasks'] as never[])
      .loginAs(admin)

    assert.lengthOf(response.inertiaProps.backgroundTasks as BackgroundTaskView[], 1)
  })
})

test.group('Tâches de fond — fermeture d’un échec', (group) => {
  useDatabase(group)

  test('ferme l’échec puis redirige ; il quitte le bandeau', async ({ client, assert }) => {
    const admin = await UserFactory.apply('platformSupport').create()
    const task = await BackgroundTaskFactory.merge({ userId: admin.id }).apply('failed').create()

    const response = await dismiss(client, admin, task.id)

    response.assertStatus(302)
    await task.refresh()
    assert.isNotNull(task.dismissedAt)
    const page = await client.get('/fr/admin').withInertia().loginAs(admin)
    assert.deepEqual(page.inertiaProps.backgroundTasks, [])
  })

  test('404 sur la tâche d’un autre membre', async ({ client, assert }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    const other = await UserFactory.apply('platformAdmin').create()
    const task = await BackgroundTaskFactory.merge({ userId: other.id }).apply('failed').create()

    const response = await dismiss(client, admin, task.id)

    response.assertStatus(404)
    await task.refresh()
    assert.isNull(task.dismissedAt)
  })

  test('refusé hors équipe du back-office', async ({ client }) => {
    const user = await UserFactory.create()
    const task = await BackgroundTaskFactory.merge({ userId: user.id }).apply('failed').create()

    const response = await dismiss(client, user, task.id)

    response.assertStatus(403)
  })

  test('identifiant non numérique : route introuvable', async ({ client }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    const response = await client
      .post('/fr/admin/background-tasks/abc/dismiss')
      .redirects(0)
      .withCsrfToken()
      .header('Accept', 'application/json')
      .loginAs(admin)
    response.assertStatus(404)
  })
})
