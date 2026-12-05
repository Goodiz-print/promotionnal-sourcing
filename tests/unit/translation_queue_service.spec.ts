import { test } from '@japa/runner'
import TranslateEntityJob from '#jobs/translate_entity_job'
import TranslationQueueService from '#services/translation_queue_service'
import { SUPPORTED_LOCALES } from '#shared/types/i18n'

type Payload = Parameters<typeof TranslateEntityJob.dispatch>[0]

/** Remplace la mise en file le temps d'un test : aucun job réel n'est créé. */
function stubDispatch(group: { each: { setup: Function } }, dispatch: (payload: Payload) => void) {
  group.each.setup(() => {
    const original = TranslateEntityJob.dispatch
    TranslateEntityJob.dispatch = dispatch as unknown as typeof TranslateEntityJob.dispatch
    return () => {
      TranslateEntityJob.dispatch = original
    }
  })
}

test.group('TranslationQueueService — queueNames', (group) => {
  const payloads: Payload[] = []
  stubDispatch(group, (payload) => {
    payloads.push(payload)
  })
  group.each.setup(() => {
    payloads.length = 0
  })

  test('traduit le nom seul vers les langues du site, sauf la langue source', async ({
    assert,
  }) => {
    const queued = await new TranslationQueueService().queueNames(12, 'de')

    assert.isTrue(queued)
    assert.lengthOf(payloads, 1)
    assert.deepInclude(payloads[0], {
      entity: 'product',
      entityId: 12,
      sourceLocale: 'de',
      fields: ['name'],
    })
    assert.sameMembers(
      payloads[0].targetLocales,
      SUPPORTED_LOCALES.filter((locale) => locale !== 'de')
    )
  })
})

test.group('TranslationQueueService — queueNames, file indisponible', (group) => {
  stubDispatch(group, () => {
    throw new Error('queue down')
  })

  test('un échec de la file est absorbé et signalé par `false`', async ({ assert }) => {
    assert.isFalse(await new TranslationQueueService().queueNames(12, 'fr'))
  })
})
