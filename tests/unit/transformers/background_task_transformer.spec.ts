import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import BackgroundTaskTransformer from '#transformers/background_task_transformer'
import type { BackgroundTaskRow } from '#shared/types/background_task'

const NOW = new Date('2026-12-15T10:00:00.000Z')

function task(overrides: Partial<BackgroundTaskRow> = {}): BackgroundTaskRow {
  return {
    id: 7,
    userId: 42,
    kind: 'translation_backfill',
    status: 'running',
    params: { entity: 'product' },
    total: 200,
    processed: 50,
    failedCount: 0,
    enqueueDone: true,
    error: null,
    startedAt: NOW,
    finishedAt: null,
    dismissedAt: null,
    createdAt: NOW,
    ...overrides,
  }
}

test.group('BackgroundTaskTransformer', (group) => {
  // Le lien est résolu par le routeur, chargé avec le serveur HTTP.
  group.setup(() => testUtils.httpServer().start())

  test('forme exacte : avancement, libellé et lien dans la langue donnée', ({ assert }) => {
    const view = new BackgroundTaskTransformer(task(), 'en').toObject()

    assert.deepEqual(view, {
      id: 7,
      kind: 'translation_backfill',
      status: 'running',
      processed: 50,
      total: 200,
      failedCount: 0,
      percent: 25,
      label: { entity: 'product', supplierName: null, title: null },
      href: '/en/admin/ai',
      error: null,
      finishedAt: null,
    })
  })

  test('n’expose ni l’auteur ni les identifiants internes', ({ assert }) => {
    const view = new BackgroundTaskTransformer(
      task({ kind: 'search_reindex', params: { runId: 12, supplierName: 'Midocean' } }),
      'fr'
    ).toObject()

    assert.notProperty(view, 'userId')
    assert.notProperty(view, 'params')
    assert.notInclude(JSON.stringify(view), '"runId"')
    assert.notInclude(JSON.stringify(view), '42')
    assert.deepEqual(view.label, { entity: null, supplierName: 'Midocean', title: null })
  })

  test('import : fiche de l’import, ou liste si l’identifiant manque', ({ assert }) => {
    const withId = new BackgroundTaskTransformer(
      task({ kind: 'import', params: { importJobId: 9, title: 'produits.csv' } }),
      'fr'
    ).toObject()
    const withoutId = new BackgroundTaskTransformer(task({ kind: 'import', params: {} }), 'fr')
    assert.equal(withId.href, '/fr/admin/imports/9')
    assert.equal(withId.label.title, 'produits.csv')
    assert.equal(withoutId.toObject().href, '/fr/admin/imports')
  })

  test('échec terminé : motif, date de fin, total inconnu', ({ assert }) => {
    const view = new BackgroundTaskTransformer(
      task({ kind: 'announcement', status: 'failed', total: null, error: 'boom', finishedAt: NOW }),
      'fr'
    ).toObject()
    assert.equal(view.href, '/fr/admin/announcements')
    assert.isNull(view.percent)
    assert.equal(view.error, 'boom')
    assert.equal(view.finishedAt, NOW.toISOString())
  })
})
