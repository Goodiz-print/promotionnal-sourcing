import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import Product from '#models/product'
import Supplier from '#models/supplier'
import app from '@adonisjs/core/services/app'
import TranslationBackfillJob from '#jobs/translation_backfill_job'
import { emptyBackfillCounts } from '#shared/helpers/translation_backfill'
import { UserFactory } from '#database/factories/user_factory'
import ModerationService from '#services/moderation_service'
import type BackgroundTaskService from '#services/background_task_service'
import TranslationBackfillService from '#services/translation_backfill_service'
import type TranslationQueueService from '#services/translation_queue_service'
import { useDatabase } from '#tests/utils/setup'
import type {
  TranslatableEntity,
  TranslationBackfillOptions,
  TranslationQueueInput,
} from '#shared/types/ai'

type QueuedCall = TranslationQueueInput

/**
 * Faux service de file : enregistre les entités mises en file sans lancer de job.
 * `failAfter` fait refuser la file à partir du n-ième appel (file indisponible).
 */
function fakeQueue(failAfter = Infinity): { calls: QueuedCall[]; queue: TranslationQueueService } {
  const calls: QueuedCall[] = []
  const queue = {
    async queueEntity(input: TranslationQueueInput) {
      calls.push(input)
      return calls.length <= failAfter
    },
  } as unknown as TranslationQueueService
  return { calls, queue }
}

/** Faux service de tâches : enregistre la clôture de la mise en file (`setTotal` / `fail`). */
function recordingTasks(): { closings: string[]; tasks: BackgroundTaskService } {
  const closings: string[] = []
  const tasks = {
    async setTotal(id: number, total: number) {
      closings.push(`setTotal:${id}:${total}`)
    },
    async fail(id: number, error: string) {
      closings.push(`fail:${id}:${error}`)
    },
  } as unknown as BackgroundTaskService
  return { closings, tasks }
}

/** Les tests qui ne suivent pas de tâche : rien ne doit être appelé. */
const fakeTasks = recordingTasks().tasks

async function count(table: string): Promise<number> {
  const [row] = await db.from(table).count('* as total')
  return Number(row.total)
}

/** Exécute le job comme le worker : hydratation du payload, puis `execute()`. */
async function runJob(payload: { entities: TranslatableEntity[]; supplierId?: number }) {
  const job = new TranslationBackfillJob()
  job.$hydrate(payload, {} as never)
  await job.execute()
}

/** Produits actifs et visibles : mêmes règles que le rattrapage. */
async function visibleProductIds(): Promise<number[]> {
  const products = await Product.query()
    .select('id')
    .withScopes((scopes) => scopes.publiclyVisible())
    .orderBy('id')
  return products.map((product) => product.id)
}

test.group('Rattrapage des traductions (#97)', (group) => {
  useDatabase(group, { seed: 'full' })

  const batchSize = TranslationBackfillService.batchSize
  group.each.teardown(() => {
    TranslationBackfillService.batchSize = batchSize
  })

  test('met en file les produits visibles, catégories, attributs et valeurs', async ({
    assert,
  }) => {
    const { calls, queue } = fakeQueue()

    const report = await new TranslationBackfillService(queue, fakeTasks).backfill()

    assert.isFalse(report.failed)
    assert.deepEqual(
      calls.filter((c) => c.entity === 'product').map((c) => c.entityId),
      await visibleProductIds()
    )
    assert.equal(report.queued.category, await count('categories'))
    assert.equal(report.queued.attribute, await count('attributes'))
    assert.equal(report.queued.attribute_value, await count('attribute_values'))
    assert.equal(report.queued.certification, await count('certifications'))
    assert.equal(report.queued.marking_technique, await count('marking_techniques'))
    assert.equal(
      calls.length,
      report.queued.product +
        report.queued.category +
        report.queued.attribute +
        report.queued.attribute_value +
        report.queued.certification +
        report.queued.marking_technique
    )
  })

  test('écarte les produits inactifs et ceux rejetés par la modération', async ({ assert }) => {
    // `limit` est ignoré par un UPDATE PostgreSQL : on cible des ids précis.
    const [first, second] = await db.from('products').orderBy('id').limit(2)
    // Écriture SQL directe : la visibilité stockée s'écrit avec (#337).
    await db
      .from('products')
      .where('id', first.id)
      .update({ is_active: false, is_publicly_visible: false })
    const reviewer = await UserFactory.apply('platformAdmin').create()
    await new ModerationService().decide({
      targetType: 'product',
      targetId: second.id,
      status: 'rejected',
      decidedBy: reviewer,
      reason: 'Photos non conformes',
    })
    const { calls, queue } = fakeQueue()

    await new TranslationBackfillService(queue, fakeTasks).backfill({ entities: ['product'] })

    const queued = calls.map((c) => c.entityId)
    assert.notInclude(queued, first.id)
    assert.notInclude(queued, second.id)
    assert.isAbove(queued.length, 0)
    assert.deepEqual(queued, await visibleProductIds())
  })

  test('supplierId restreint les produits à cette fiche (rattachement, #240)', async ({
    assert,
  }) => {
    const supplier = await Supplier.findByOrFail('slug', 'nordic-promo')
    const rows = await Product.query().select('id').where('supplierId', supplier.id)
    const fiche = new Set(rows.map((row) => row.id))
    const visible = await visibleProductIds()
    const ownIds = visible.filter((id) => fiche.has(id))
    const { calls, queue } = fakeQueue()

    const report = await new TranslationBackfillService(queue, fakeTasks).backfill({
      entities: ['product'],
      supplierId: supplier.id,
    })

    const queued = calls.map((c) => c.entityId)
    assert.isAbove(queued.length, 0)
    assert.isTrue(queued.every((id) => fiche.has(id)))
    assert.deepEqual(queued, ownIds)
    assert.equal(report.queued.product, queued.length)
  })

  test('une fiche non rattachée n’est pas traduite, même ciblée (#240)', async ({ assert }) => {
    const supplier = await Supplier.findByOrFail('slug', 'nordic-promo')
    // Par le modèle : le détachement recalcule la visibilité stockée (#337).
    await supplier.merge({ organizationId: null }).save()
    const { calls, queue } = fakeQueue()

    await new TranslationBackfillService(queue, fakeTasks).backfill({
      entities: ['product'],
      supplierId: supplier.id,
    })

    assert.lengthOf(calls, 0)
  })

  test("transmet la langue source de l'entité", async ({ assert }) => {
    const category = await db.from('categories').orderBy('id').firstOrFail()
    await db.from('categories').where('id', category.id).update({ source_locale: 'bg' })
    const { calls, queue } = fakeQueue()

    await new TranslationBackfillService(queue, fakeTasks).backfill({ entities: ['category'] })

    const call = calls.find((c) => c.entityId === category.id)
    assert.equal(call?.sourceLocale, 'bg')
  })

  test('respecte le filtre de types et la limite par type', async ({ assert }) => {
    const { calls, queue } = fakeQueue()

    const report = await new TranslationBackfillService(queue, fakeTasks).backfill({
      entities: ['product', 'category'],
      limit: 1,
    })

    assert.isFalse(report.failed)
    assert.deepEqual(report.queued, {
      product: 1,
      category: 1,
      attribute: 0,
      attribute_value: 0,
      certification: 0,
      marking_technique: 0,
    })
    assert.deepEqual(calls.map((c) => c.entity).sort(), ['category', 'product'])
  })

  test("s'arrête au premier job refusé par la file et ne le compte pas", async ({ assert }) => {
    const { calls, queue } = fakeQueue(1)

    const report = await new TranslationBackfillService(queue, fakeTasks).backfill({
      entities: ['category'],
    })

    assert.isTrue(report.failed)
    assert.equal(report.queued.category, 1)
    assert.lengthOf(calls, 2)
  })

  test('traverse plusieurs lots sans doublon ni oubli, par identifiant croissant', async ({
    assert,
  }) => {
    TranslationBackfillService.batchSize = 2
    const { calls, queue } = fakeQueue()

    const report = await new TranslationBackfillService(queue, fakeTasks).backfill({
      entities: ['product', 'category'],
    })

    const products = calls.filter((c) => c.entity === 'product').map((c) => c.entityId)
    const categories = calls.filter((c) => c.entity === 'category').map((c) => c.entityId)
    const categoryIds = await db.from('categories').orderBy('id').select('id')
    assert.isAbove(products.length, 2)
    assert.deepEqual(products, await visibleProductIds())
    assert.deepEqual(
      categories,
      categoryIds.map((row: { id: number }) => row.id)
    )
    assert.deepEqual(report.queued.product, products.length)
    assert.deepEqual(report.queued.category, categories.length)
    assert.isFalse(report.failed)
  })

  test('une limite à cheval sur plusieurs lots retient les premiers identifiants', async ({
    assert,
  }) => {
    TranslationBackfillService.batchSize = 2
    const { calls, queue } = fakeQueue()

    const report = await new TranslationBackfillService(queue, fakeTasks).backfill({
      entities: ['product'],
      limit: 3,
    })

    const visible = await visibleProductIds()
    assert.deepEqual(
      calls.map((c) => c.entityId),
      visible.slice(0, 3)
    )
    assert.equal(report.queued.product, 3)
  })

  test('un refus au milieu du deuxième lot arrête tout, les mises en file réussies comptées', async ({
    assert,
  }) => {
    TranslationBackfillService.batchSize = 2
    const { calls, queue } = fakeQueue(3)

    const report = await new TranslationBackfillService(queue, fakeTasks).backfill({
      entities: ['product', 'category'],
    })

    assert.isTrue(report.failed)
    assert.equal(report.queued.product, 3)
    assert.equal(report.queued.category, 0)
    assert.lengthOf(calls, 4)
    assert.isTrue(calls.every((c) => c.entity === 'product'))
  })

  test('un refus sur le deuxième type garde le compte du premier', async ({ assert }) => {
    const visible = await visibleProductIds()
    const products = visible.length
    const { calls, queue } = fakeQueue(products)

    const report = await new TranslationBackfillService(queue, fakeTasks).backfill({
      entities: ['product', 'category', 'attribute'],
    })

    assert.isTrue(report.failed)
    assert.equal(report.queued.product, products)
    assert.equal(report.queued.category, 0)
    assert.equal(report.queued.attribute, 0)
    assert.equal(calls.at(-1)?.entity, 'category')
  })

  test('aucun type demandé ou une limite à zéro : rien en file', async ({ assert }) => {
    const { calls, queue } = fakeQueue()
    const service = new TranslationBackfillService(queue, fakeTasks)

    const none = await service.backfill({ entities: [] })
    const zero = await service.backfill({ entities: ['category'], limit: 0 })

    assert.lengthOf(calls, 0)
    assert.isFalse(none.failed)
    assert.isFalse(zero.failed)
    assert.equal(zero.queued.category, 0)
  })

  test('supplierId ne restreint que les produits, pas les autres types', async ({ assert }) => {
    const supplier = await Supplier.findByOrFail('slug', 'nordic-promo')
    const { queue } = fakeQueue()

    const report = await new TranslationBackfillService(queue, fakeTasks).backfill({
      entities: ['category'],
      supplierId: supplier.id,
    })

    assert.equal(report.queued.category, await count('categories'))
  })

  test('le job transmet supplierId seulement quand il est fourni', async ({ assert }) => {
    const received: TranslationBackfillOptions[] = []
    app.container.swap(
      TranslationBackfillService,
      () =>
        ({
          backfill: async (options: TranslationBackfillOptions) => {
            received.push(options)
            return { queued: emptyBackfillCounts(), failed: false }
          },
        }) as unknown as TranslationBackfillService
    )

    try {
      await runJob({ entities: ['product'], supplierId: 7 })
      await runJob({ entities: ['category'] })
    } finally {
      app.container.restore(TranslationBackfillService)
    }

    assert.deepEqual(received, [
      { entities: ['product'], supplierId: 7 },
      { entities: ['category'] },
    ])
  })
  test('suivi par une tâche : chaque mise en file porte la tâche, puis le total est fixé', async ({
    assert,
  }) => {
    const { calls, queue } = fakeQueue()
    const { closings, tasks } = recordingTasks()

    const report = await new TranslationBackfillService(queue, tasks).backfill({
      entities: ['category'],
      taskId: 42,
    })

    assert.isAbove(calls.length, 0)
    assert.isTrue(calls.every((call) => call.taskId === 42))
    assert.deepEqual(closings, [`setTotal:42:${report.queued.category}`])
  })

  test('suivi par une tâche : une file refusée clôt la tâche en échec', async ({ assert }) => {
    const { queue } = fakeQueue(1)
    const { closings, tasks } = recordingTasks()

    await new TranslationBackfillService(queue, tasks).backfill({
      entities: ['category'],
      taskId: 7,
    })

    assert.deepEqual(closings, ['fail:7:Queue unavailable'])
  })

  test("sans tâche, le registre des tâches n'est pas sollicité", async ({ assert }) => {
    const { queue } = fakeQueue()
    const { closings, tasks } = recordingTasks()

    await new TranslationBackfillService(queue, tasks).backfill({ entities: ['category'] })

    assert.deepEqual(closings, [])
  })
})
