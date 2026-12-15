import { test } from '@japa/runner'
import type { Page } from 'playwright'
import app from '@adonisjs/core/services/app'
import aiConfig from '#config/ai'
import { CategoryFactory } from '#database/factories/category_factory'
import { UserFactory } from '#database/factories/user_factory'
import BackgroundTask from '#models/background_task'
import { BackgroundTaskFactory } from '#database/factories/background_task_factory'
import BackgroundTaskService from '#services/background_task_service'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { assertToast, button } from '#tests/browser/utils/pages'
import { createOrganizationWithOwner } from '#tests/utils/organizations'

/**
 * Bandeau des tâches de fond du back-office, sous la topbar : l'utilisateur y
 * suit ses propres demandes (avancement, échec à fermer). Invisible hors de
 * l'équipe du back-office.
 */
const ticker = (page: Page) => page.getByTestId('background-task-ticker')

async function reload(page: Page): Promise<void> {
  await page.reload()
  await waitForHydration(page)
}

async function progressText(page: Page): Promise<string> {
  return (await page.getByTestId('background-task-progress').textContent()) ?? ''
}

test.group('Admin — bandeau des tâches de fond', (group) => {
  useBrowserApp(group)

  test('affiche la tâche en cours et suit sa progression après rechargement', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    const task = await BackgroundTaskFactory.apply('running')
      .merge({ userId: admin.id, total: 1834, processed: 412, params: { entity: 'product' } })
      .create()
    await browserContext.loginAs(admin)

    const page = await visit('/fr/admin')
    await waitForHydration(page)
    await ticker(page).waitFor()
    await page.assertTextContains(
      '[data-testid="background-task-ticker"]',
      'Rattrapage des traductions'
    )
    await page.assertTextContains('[data-testid="background-task-ticker"]', 'Produit')
    assert.match(await progressText(page), /^412 \/ 1\s834$/)
    const bar = ticker(page).getByRole('progressbar')
    assert.equal(await bar.getAttribute('aria-valuenow'), '22')

    const service = await app.container.make(BackgroundTaskService)
    await service.progress(task.id, { processed: 917 })

    await reload(page)
    await ticker(page).waitFor()
    assert.match(await progressText(page), /^917 \/ 1\s834$/)
    assert.equal(await bar.getAttribute('aria-valuenow'), '50')
  })

  test('« Lancer le rattrapage » fait apparaître la tâche, close une fois les traductions faites', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    await CategoryFactory.createMany(2)
    await browserContext.loginAs(admin)
    // IA activée, sans clé : chaque traduction est un no-op compté comme traité
    // (QUEUE_DRIVER=sync, le rattrapage s'exécute dans la requête).
    const saved = {
      enabled: aiConfig.translation.enabled,
      claude: aiConfig.claude.apiKey,
      mistral: aiConfig.mistral.apiKey,
    }
    aiConfig.translation.enabled = true
    aiConfig.claude.apiKey = undefined
    aiConfig.mistral.apiKey = undefined

    try {
      const page = await visit('/fr/admin/ai')
      await waitForHydration(page)
      await page.getByLabel('Type de contenu').selectOption('category')
      await button(page, 'Lancer le rattrapage').click()
      await assertToast(page, /Rattrapage mis en file/)

      const item = ticker(page).locator('[data-status]')
      await item.waitFor()
      await page.assertTextContains(
        '[data-testid="background-task-ticker"]',
        'Rattrapage des traductions'
      )
      assert.equal(await item.getAttribute('data-status'), 'succeeded')
    } finally {
      aiConfig.translation.enabled = saved.enabled
      aiConfig.claude.apiKey = saved.claude
      aiConfig.mistral.apiKey = saved.mistral
    }

    const task = await BackgroundTask.query().where('userId', admin.id).firstOrFail()
    assert.equal(task.kind, 'translation_backfill')
    assert.equal(task.status, 'succeeded')
    assert.isAbove(task.total ?? 0, 0)
    assert.equal(task.processed, task.total)
  })

  test('un échec se ferme et reste fermé après rechargement', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    const task = await BackgroundTaskFactory.apply('failed').merge({ userId: admin.id }).create()
    await browserContext.loginAs(admin)

    const page = await visit('/fr/admin')
    await waitForHydration(page)
    await ticker(page).getByTestId('background-task-error').waitFor()

    await ticker(page).getByRole('button', { name: 'Fermer', exact: true }).click()
    await ticker(page).waitFor({ state: 'detached' })

    await reload(page)
    assert.equal(await ticker(page).count(), 0)
    await task.refresh()
    assert.isNotNull(task.dismissedAt)
  })

  test('hors de l’équipe du back-office, aucun bandeau', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const { owner } = await createOrganizationWithOwner()
    await BackgroundTaskFactory.apply('running').merge({ userId: owner.id }).create()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/dashboard')
    await waitForHydration(page)
    assert.equal(await ticker(page).count(), 0)
  })
})
