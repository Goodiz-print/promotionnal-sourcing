import { test } from '@japa/runner'
import {
  availableAdminWidgets,
  isWidgetVisible,
  isWidgetVisibleByDefault,
  moveWidget,
  organizationDashboardWidgets,
  resolveDashboardLayout,
  visibleWidgetKeys,
} from '#shared/helpers/dashboard_widgets'
import { ADMIN_DASHBOARD_WIDGETS, type DashboardWidgetState } from '#shared/types/dashboard'

const ALL_PERMISSIONS = { ops: true, queue: true, monitoring: true }

test.group('availableAdminWidgets', () => {
  test('tous les droits ouvrent tous les widgets, dans l’ordre du catalogue', ({ assert }) => {
    assert.deepEqual(availableAdminWidgets(ALL_PERMISSIONS), [...ADMIN_DASHBOARD_WIDGETS])
  })

  test('sans droit, seuls les compteurs restent', ({ assert }) => {
    assert.deepEqual(availableAdminWidgets({ ops: false, queue: false, monitoring: false }), [
      'counters',
    ])
  })

  test('chaque droit ouvre son widget', ({ assert }) => {
    assert.deepEqual(availableAdminWidgets({ ops: true, queue: false, monitoring: false }), [
      'counters',
      'platformHealth',
    ])
    assert.deepEqual(availableAdminWidgets({ ops: false, queue: true, monitoring: false }), [
      'counters',
      'queueHealth',
    ])
    assert.deepEqual(availableAdminWidgets({ ops: false, queue: false, monitoring: true }), [
      'counters',
      'kpis',
    ])
  })
})

test.group('organizationDashboardWidgets', () => {
  test('selon le type de l’organisation', ({ assert }) => {
    assert.deepEqual(organizationDashboardWidgets('buyer'), ['buyerSummary'])
    assert.deepEqual(organizationDashboardWidgets('supplier'), ['supplierSummary'])
    assert.deepEqual(organizationDashboardWidgets('both'), ['buyerSummary', 'supplierSummary'])
  })

  test('renvoie une copie modifiable sans toucher au catalogue', ({ assert }) => {
    organizationDashboardWidgets('both').pop()
    assert.lengthOf(organizationDashboardWidgets('both'), 2)
  })
})

test.group('isWidgetVisibleByDefault', () => {
  test('les KPI sont masqués par défaut, le reste est visible', ({ assert }) => {
    assert.isFalse(isWidgetVisibleByDefault('kpis'))
    assert.isTrue(isWidgetVisibleByDefault('counters'))
    assert.isTrue(isWidgetVisibleByDefault('platformHealth'))
    assert.isTrue(isWidgetVisibleByDefault('buyerSummary'))
  })
})

test.group('resolveDashboardLayout', () => {
  const available = availableAdminWidgets(ALL_PERMISSIONS)

  test('sans préférence : ordre du catalogue et visibilité par défaut', ({ assert }) => {
    assert.deepEqual(resolveDashboardLayout({ kind: 'admin', available, saved: null }), [
      { key: 'counters', visible: true },
      { key: 'platformHealth', visible: true },
      { key: 'queueHealth', visible: true },
      { key: 'kpis', visible: false },
    ])
  })

  test('garde l’ordre et la visibilité enregistrés, puis ajoute les widgets jamais réglés', ({
    assert,
  }) => {
    const saved: DashboardWidgetState[] = [
      { key: 'kpis', visible: true },
      { key: 'counters', visible: false },
    ]
    assert.deepEqual(resolveDashboardLayout({ kind: 'admin', available, saved }), [
      { key: 'kpis', visible: true },
      { key: 'counters', visible: false },
      { key: 'platformHealth', visible: true },
      { key: 'queueHealth', visible: true },
    ])
  })

  test('retire les widgets devenus inaccessibles et ceux d’un autre tableau de bord', ({
    assert,
  }) => {
    const saved: DashboardWidgetState[] = [
      { key: 'buyerSummary', visible: true },
      { key: 'kpis', visible: true },
      { key: 'queueHealth', visible: false },
    ]
    assert.deepEqual(
      resolveDashboardLayout({ kind: 'admin', available: ['counters', 'queueHealth'], saved }),
      [
        { key: 'queueHealth', visible: false },
        { key: 'counters', visible: true },
      ]
    )
  })

  test('ignore une clé inconnue et ne garde que la première occurrence d’une clé', ({ assert }) => {
    const saved = [
      { key: 'legacy', visible: true },
      { key: 'supplierSummary', visible: false },
      { key: 'supplierSummary', visible: true },
    ] as unknown as DashboardWidgetState[]
    assert.deepEqual(
      resolveDashboardLayout({
        kind: 'organization',
        available: organizationDashboardWidgets('both'),
        saved,
      }),
      [
        { key: 'supplierSummary', visible: false },
        { key: 'buyerSummary', visible: true },
      ]
    )
  })

  test('ne recopie que la clé et la visibilité', ({ assert }) => {
    const saved = [
      { key: 'counters', visible: true, extra: 'x' },
    ] as unknown as DashboardWidgetState[]
    const [first] = resolveDashboardLayout({ kind: 'admin', available: ['counters'], saved })
    assert.deepEqual(first, { key: 'counters', visible: true })
  })
})

test.group('isWidgetVisible / visibleWidgetKeys', () => {
  const layout: DashboardWidgetState[] = [
    { key: 'kpis', visible: true },
    { key: 'counters', visible: false },
    { key: 'queueHealth', visible: true },
  ]

  test('un widget est visible s’il est présent et coché', ({ assert }) => {
    assert.isTrue(isWidgetVisible(layout, 'kpis'))
    assert.isFalse(isWidgetVisible(layout, 'counters'))
    assert.isFalse(isWidgetVisible(layout, 'platformHealth'))
  })

  test('les clés visibles suivent l’ordre de la disposition', ({ assert }) => {
    assert.deepEqual(visibleWidgetKeys(layout), ['kpis', 'queueHealth'])
  })
})

test.group('moveWidget', () => {
  const list = ['a', 'b', 'c']

  test('monte et descend d’un rang', ({ assert }) => {
    assert.deepEqual(moveWidget(list, 1, -1), ['b', 'a', 'c'])
    assert.deepEqual(moveWidget(list, 1, 1), ['a', 'c', 'b'])
  })

  test('hors bornes, renvoie une copie inchangée', ({ assert }) => {
    assert.deepEqual(moveWidget(list, 0, -1), list)
    assert.deepEqual(moveWidget(list, 2, 1), list)
    assert.deepEqual(moveWidget(list, 5, -1), list)
    assert.notStrictEqual(moveWidget(list, 0, -1), list)
  })

  test('ne modifie pas la liste d’origine', ({ assert }) => {
    moveWidget(list, 0, 1)
    assert.deepEqual(list, ['a', 'b', 'c'])
  })
})
