import { test } from '@japa/runner'
import aiConfig from '#config/ai'
import { TranslationProviderError, TranslationRefusedError } from '#exceptions/ai_errors'
import TranslateEntityJob from '#jobs/translate_entity_job'
import type BackgroundTaskService from '#services/background_task_service'
import type TranslationService from '#services/translation_service'
import ReferenceDataCache from '#services/reference_data/reference_data_cache'

/** Faux service de tâches : ne fait rien, car les tests ne s'intéressent pas aux tâches. */
const fakeTasks = {
  incrementProcessed: async () => {},
} as unknown as BackgroundTaskService

const PAYLOAD = {
  entity: 'product' as const,
  entityId: 12,
  sourceLocale: 'fr',
  targetLocales: ['en', 'de'],
}

/** Contexte d'exécution minimal, comme le fournit le worker. */
const JOB_CONTEXT = {
  jobId: 'job-test',
  name: 'TranslateEntityJob',
  attempt: 1,
  queue: 'default',
  priority: 5,
  acquiredAt: new Date(),
  stalledCount: 0,
}

/** Faux service de tâches qui enregistre chaque élément compté (`ok` ou `failed`). */
function countingTasks(): { counted: string[]; tasks: BackgroundTaskService } {
  const counted: string[] = []
  const tasks = {
    async incrementProcessed(id: number, options?: { failed?: boolean }) {
      counted.push(`${id}:${options?.failed ? 'failed' : 'ok'}`)
    },
  } as unknown as BackgroundTaskService
  return { counted, tasks }
}

/** Job d'un rattrapage suivi par la tâche 5. */
function taskJobWith(
  translate: (input: typeof PAYLOAD) => Promise<unknown>,
  tasks: BackgroundTaskService
) {
  const job = new TranslateEntityJob(
    { translate } as unknown as TranslationService,
    new ReferenceDataCache(),
    tasks
  )
  job.$hydrate({ ...PAYLOAD, taskId: 5 }, JOB_CONTEXT)
  return job
}

/** Job hydraté comme par le worker, avec un faux `TranslationService`. */
function jobWith(
  translate: (input: typeof PAYLOAD) => Promise<unknown>,
  cache: ReferenceDataCache = new ReferenceDataCache(),
  tasks: BackgroundTaskService = fakeTasks
) {
  const job = new TranslateEntityJob({ translate } as unknown as TranslationService, cache, tasks)
  job.$hydrate(PAYLOAD, {
    jobId: 'job-test',
    name: 'TranslateEntityJob',
    attempt: 1,
    queue: 'default',
    priority: 5,
    acquiredAt: new Date(),
    stalledCount: 0,
  })
  return job
}

test.group('TranslateEntityJob', (group) => {
  const saved = {
    enabled: aiConfig.translation.enabled,
    provider: aiConfig.provider,
    mistralKey: aiConfig.mistral.apiKey,
    claudeKey: aiConfig.claude.apiKey,
  }

  group.each.setup(() => {
    aiConfig.translation.enabled = true
    aiConfig.provider = 'claude'
    aiConfig.mistral.apiKey = undefined
    aiConfig.claude.apiKey = 'sk-ant-test'
    return () => {
      aiConfig.translation.enabled = saved.enabled
      aiConfig.provider = saved.provider
      aiConfig.mistral.apiKey = saved.mistralKey
      aiConfig.claude.apiKey = saved.claudeKey
    }
  })

  test('traduit l’entité de la charge quand l’IA est activée et la clé présente', async ({
    assert,
  }) => {
    const calls: (typeof PAYLOAD)[] = []
    await jobWith(async (input) => calls.push(input)).execute()

    assert.deepEqual(calls, [PAYLOAD])
  })

  test('ne fait rien tant que la traduction est désactivée', async ({ assert }) => {
    aiConfig.translation.enabled = false
    let called = false
    await jobWith(async () => (called = true)).execute()

    assert.isFalse(called)
  })

  test('sans clé du fournisseur actif, ne fait rien et n’échoue pas', async ({ assert }) => {
    // La clé de l'autre fournisseur ne compte pas.
    aiConfig.claude.apiKey = undefined
    aiConfig.mistral.apiKey = 'mistral-key'
    let called = false
    await jobWith(async () => (called = true)).execute()

    assert.isFalse(called)
  })

  test('un refus du modèle n’est pas rejoué : le job se termine sans erreur', async ({
    assert,
  }) => {
    await assert.doesNotReject(() =>
      jobWith(async () => {
        throw new TranslationRefusedError()
      }).execute()
    )
  })

  test('une autre erreur du fournisseur remonte pour que la queue rejoue', async ({ assert }) => {
    await assert.rejects(
      () =>
        jobWith(async () => {
          throw new TranslationProviderError('invalid JSON')
        }).execute(),
      /invalid JSON/
    )
  })

  test('invalide les jeux de référence de l’entité traduite, pas ceux des autres', async ({
    assert,
  }) => {
    const cache = new ReferenceDataCache()
    await cache.remember('categories', async () => 'categories')
    await cache.remember('certifications', async () => 'certifications')
    const payload = { ...PAYLOAD, entity: 'category' as const }
    const job = new TranslateEntityJob(
      { translate: async () => 'ok' } as unknown as TranslationService,
      cache,
      fakeTasks
    )
    job.$hydrate(payload, {
      jobId: 'job-test',
      name: 'TranslateEntityJob',
      attempt: 1,
      queue: 'default',
      priority: 5,
      acquiredAt: new Date(),
      stalledCount: 0,
    })
    await job.execute()

    assert.isFalse(cache.has('categories'))
    assert.isTrue(cache.has('certifications'))
  })

  test('une traduction en échec n’invalide rien', async ({ assert }) => {
    const cache = new ReferenceDataCache()
    await cache.remember('categories', async () => 'categories')
    await jobWith(async () => {
      throw new TranslationProviderError('boom')
    }, cache)
      .execute()
      .catch(() => undefined)

    assert.isTrue(cache.has('categories'))
  })
  test('suivi par une tâche : une traduction réussie compte un élément traité', async ({
    assert,
  }) => {
    const { counted, tasks } = countingTasks()
    await taskJobWith(async () => 'ok', tasks).execute()

    assert.deepEqual(counted, ['5:ok'])
  })

  test('suivi par une tâche : IA désactivée, l’élément compte comme traité', async ({ assert }) => {
    aiConfig.translation.enabled = false
    const { counted, tasks } = countingTasks()
    await taskJobWith(async () => 'ok', tasks).execute()

    assert.deepEqual(counted, ['5:ok'])
  })

  test('suivi par une tâche : un refus du modèle compte un élément échoué', async ({ assert }) => {
    const { counted, tasks } = countingTasks()
    await taskJobWith(async () => {
      throw new TranslationRefusedError()
    }, tasks).execute()

    assert.deepEqual(counted, ['5:failed'])
  })

  test('suivi par une tâche : une erreur rejouable ne compte rien avant l’échec définitif', async ({
    assert,
  }) => {
    const { counted, tasks } = countingTasks()
    const job = taskJobWith(async () => {
      throw new TranslationProviderError('boom')
    }, tasks)
    await job.execute().catch(() => undefined)
    assert.deepEqual(counted, [])

    await job.failed(new Error('boom'))
    assert.deepEqual(counted, ['5:failed'])
  })

  test('sans tâche, rien n’est compté', async ({ assert }) => {
    const { counted, tasks } = countingTasks()
    await jobWith(async () => 'ok', new ReferenceDataCache(), tasks).execute()

    assert.deepEqual(counted, [])
  })
})
