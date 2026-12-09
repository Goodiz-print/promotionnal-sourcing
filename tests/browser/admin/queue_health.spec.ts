import { test } from '@japa/runner'
import type { Page } from 'playwright'
import type { Assert } from '@japa/assert'
import db from '@adonisjs/lucid/services/db'
import { UserFactory } from '#database/factories/user_factory'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { QUEUE_DEFAULT_PRIORITY, QUEUE_PRIORITY_SCORE_MULTIPLIER } from '#shared/types/health'

/**
 * Supervision par file (#333) : un même retard alerte sur `critical`, pas sur
 * `default` ni `bulk`. Vu sur l'écran de la file d'attente (carte par file,
 * badge « En retard » de la liste) et sur la santé plateforme (détail de la
 * sonde « queue »). Les jobs sont écrits directement dans `queue_jobs`.
 */
interface LateJob {
  id: string
  queue: string
  name: string
  dueAt: number
}

function delayedJob({ id, queue, name, dueAt }: LateJob) {
  return {
    id,
    queue,
    status: 'delayed',
    data: JSON.stringify({ id, name, payload: {}, attempts: 0 }),
    score: QUEUE_DEFAULT_PRIORITY * QUEUE_PRIORITY_SCORE_MULTIPLIER + dueAt,
    execute_at: dueAt,
  }
}

async function seedLateJobs(): Promise<void> {
  const now = Date.now()
  const tenMinutesAgo = now - 10 * 60_000
  await db.table('queue_jobs').multiInsert([
    delayedJob({ id: 'mail', queue: 'critical', name: 'SendMailJob', dueAt: tenMinutesAgo }),
    delayedJob({ id: 'index', queue: 'default', name: 'IndexProductJob', dueAt: tenMinutesAgo }),
    delayedJob({
      id: 'variant',
      queue: 'bulk',
      name: 'GenerateImageVariantsJob',
      dueAt: now - 2 * 3_600_000,
    }),
  ])
}

const jobRow = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name })

async function reload(page: Page): Promise<void> {
  await page.reload()
  await waitForHydration(page)
}

async function assertQueueScreen(page: Page, assert: Assert): Promise<void> {
  await page.assertTextContains('[data-testid="queue-health-critical"]', 'En difficulté')
  await page.assertTextContains('[data-testid="queue-health-critical"]', '1 en retard')
  await page.assertTextContains('[data-testid="queue-health-default"]', 'À jour')
  await page.assertTextContains('[data-testid="queue-health-bulk"]', 'À jour')

  assert.equal(await jobRow(page, 'SendMailJob').getByText('En retard').count(), 1)
  assert.equal(await jobRow(page, 'IndexProductJob').getByText('En retard').count(), 0)
  assert.equal(await jobRow(page, 'GenerateImageVariantsJob').getByText('En retard').count(), 0)
}

test.group('Admin — santé de la queue par file (#333)', (group) => {
  useBrowserApp(group)

  test('la file d’attente juge chaque file avec son seuil', async ({
    visit,
    browserContext,
    assert,
  }) => {
    await seedLateJobs()
    const admin = await UserFactory.apply('platformAdmin').create()
    await browserContext.loginAs(admin)

    const page = await visit('/fr/admin/queue')
    await page.getByTestId('queue-health-by-queue').waitFor()
    await assertQueueScreen(page, assert)

    // Rechargement complet : l'état est relu en base, à l'identique.
    await reload(page)
    await assertQueueScreen(page, assert)
  })

  test('la santé plateforme nomme la file en retard', async ({ visit, browserContext }) => {
    await seedLateJobs()
    const admin = await UserFactory.apply('platformAdmin').create()
    await browserContext.loginAs(admin)

    const page = await visit('/fr/admin/health')
    await page.getByTestId('health-queue').waitFor()
    await page.assertTextContains('[data-testid="health-queue"]', 'critical: 1 overdue')

    await reload(page)
    await page.assertTextContains('[data-testid="health-queue"]', 'critical: 1 overdue')
  })
})
