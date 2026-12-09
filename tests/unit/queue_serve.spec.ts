import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import env from '#start/env'
import QueueServe from '../../commands/queue_serve.js'
import { parseQueueNames } from '#shared/helpers/queue'

/**
 * `queue:serve` lit ses files dans `QUEUE_NAMES` quand `--queue` est absent
 * (#333). Le worker lui-même n'est pas démarré : seule la résolution est testée.
 */
test.group('queue:serve — files par variable d’environnement', (group) => {
  group.each.setup(() => {
    const initial = env.get('QUEUE_NAMES')
    return () => env.set('QUEUE_NAMES', initial)
  })

  test('sans --queue ni QUEUE_NAMES : les trois files, par priorité', async ({ assert }) => {
    env.set('QUEUE_NAMES', parseQueueNames(undefined).join(','))
    const command = await ace.create(QueueServe, [])

    command.applyEnvironmentQueues()

    assert.equal(command.queue, 'critical,default,bulk')
  })

  test('sans --queue : les files de QUEUE_NAMES', async ({ assert }) => {
    env.set('QUEUE_NAMES', 'bulk')
    const command = await ace.create(QueueServe, [])

    command.applyEnvironmentQueues()

    assert.equal(command.queue, 'bulk')
  })

  test('--queue l’emporte sur QUEUE_NAMES', async ({ assert }) => {
    env.set('QUEUE_NAMES', 'bulk')
    const command = await ace.create(QueueServe, ['--queue=critical'])

    command.applyEnvironmentQueues()

    assert.equal(command.queue, 'critical')
  })

  test('--all-queues l’emporte aussi', async ({ assert }) => {
    env.set('QUEUE_NAMES', 'bulk')
    const command = await ace.create(QueueServe, ['--all-queues'])

    command.applyEnvironmentQueues()

    assert.isUndefined(command.queue)
  })
})
