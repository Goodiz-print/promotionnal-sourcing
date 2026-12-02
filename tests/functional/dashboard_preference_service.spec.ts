import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { UserDashboardPreferenceFactory } from '#database/factories/user_dashboard_preference_factory'
import { UserFactory } from '#database/factories/user_factory'
import UserDashboardPreference from '#models/user_dashboard_preference'
import DashboardPreferenceService from '#services/dashboard_preference_service'
import { useDatabase } from '#tests/utils/setup'
import type { DashboardWidgetState } from '#shared/types/dashboard'

const ADMIN_WIDGETS = ['counters', 'platformHealth', 'queueHealth', 'kpis'] as const

test.group('DashboardPreferenceService — layoutFor', (group) => {
  useDatabase(group, { seed: 'none' })

  test('sans préférence : disposition par défaut, KPI masqués', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(DashboardPreferenceService)

    assert.deepEqual(await service.layoutFor(user, 'admin', ADMIN_WIDGETS), [
      { key: 'counters', visible: true },
      { key: 'platformHealth', visible: true },
      { key: 'queueHealth', visible: true },
      { key: 'kpis', visible: false },
    ])
  })

  test('préférence partielle : complétée des widgets jamais réglés', async ({ assert }) => {
    const user = await UserFactory.create()
    await UserDashboardPreferenceFactory.merge({
      userId: user.id,
      widgets: [{ key: 'queueHealth', visible: false }],
    }).create()
    const service = await app.container.make(DashboardPreferenceService)

    assert.deepEqual(await service.layoutFor(user, 'admin', ['counters', 'queueHealth']), [
      { key: 'queueHealth', visible: false },
      { key: 'counters', visible: true },
    ])
  })

  test('ignore une clé obsolète et la préférence d’un autre utilisateur ou tableau', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()
    await UserDashboardPreferenceFactory.merge({
      userId: user.id,
      dashboard: 'organization',
      widgets: [
        { key: 'retired', visible: true },
        { key: 'buyerSummary', visible: false },
      ] as unknown as DashboardWidgetState[],
    }).create()
    await UserDashboardPreferenceFactory.merge({
      userId: other.id,
      dashboard: 'organization',
      widgets: [{ key: 'supplierSummary', visible: false }],
    }).create()
    const service = await app.container.make(DashboardPreferenceService)

    assert.deepEqual(
      await service.layoutFor(user, 'organization', ['buyerSummary', 'supplierSummary']),
      [
        { key: 'buyerSummary', visible: false },
        { key: 'supplierSummary', visible: true },
      ]
    )
    assert.deepEqual(await service.layoutFor(user, 'admin', ['counters']), [
      { key: 'counters', visible: true },
    ])
  })
})

test.group('DashboardPreferenceService — save', (group) => {
  useDatabase(group, { seed: 'none' })

  test('crée puis remplace la disposition (une ligne par tableau de bord)', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(DashboardPreferenceService)

    await service.save(user, 'admin', [{ key: 'kpis', visible: true }])
    await service.save(user, 'admin', [
      { key: 'counters', visible: false },
      { key: 'kpis', visible: true },
    ])
    await service.save(user, 'organization', [{ key: 'buyerSummary', visible: false }])

    const rows = await UserDashboardPreference.query()
      .select('dashboard', 'widgets')
      .where('userId', user.id)
      .orderBy('dashboard')
    assert.deepEqual(
      rows.map((row) => ({ dashboard: row.dashboard, widgets: row.widgets })),
      [
        {
          dashboard: 'admin',
          widgets: [
            { key: 'counters', visible: false },
            { key: 'kpis', visible: true },
          ],
        },
        { dashboard: 'organization', widgets: [{ key: 'buyerSummary', visible: false }] },
      ]
    )
  })

  test('ne stocke que la clé et la visibilité', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(DashboardPreferenceService)

    await service.save(user, 'admin', [
      { key: 'kpis', visible: true, label: 'x' } as unknown as DashboardWidgetState,
    ])

    const row = await UserDashboardPreference.query()
      .select('widgets')
      .where('userId', user.id)
      .firstOrFail()
    assert.deepEqual(row.widgets, [{ key: 'kpis', visible: true }])
  })

  test('garde les réglages des widgets absents de l’envoi (devenus inaccessibles)', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(DashboardPreferenceService)
    await service.save(user, 'organization', [
      { key: 'supplierSummary', visible: false },
      { key: 'buyerSummary', visible: true },
    ])

    const stored = await service.save(user, 'organization', [
      { key: 'buyerSummary', visible: false },
    ])

    assert.deepEqual(stored, [
      { key: 'buyerSummary', visible: false },
      { key: 'supplierSummary', visible: false },
    ])
    assert.deepEqual(
      await service.layoutFor(user, 'organization', ['buyerSummary', 'supplierSummary']),
      stored
    )
  })

  test('deux envois simultanés laissent une seule ligne', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(DashboardPreferenceService)

    await Promise.all([
      service.save(user, 'admin', [{ key: 'kpis', visible: true }]),
      service.save(user, 'admin', [{ key: 'kpis', visible: false }]),
    ])

    const rows = await UserDashboardPreference.query().select('id').where('userId', user.id)
    assert.lengthOf(rows, 1)
  })
})
