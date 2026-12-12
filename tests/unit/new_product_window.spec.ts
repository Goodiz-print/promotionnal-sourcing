import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import catalogueConfig from '#config/catalogue'
import { newProductWindowStart } from '#services/new_product_window'

test.group('Fenêtre « Nouveautés »', (group) => {
  const configured = catalogueConfig.newProductWindowMonths
  group.each.teardown(() => {
    catalogueConfig.newProductWindowMonths = configured
  })

  test('six mois par défaut, à minuit', ({ assert }) => {
    const start = newProductWindowStart(DateTime.fromISO('2026-12-11T15:30:00'))

    assert.equal(configured, 6)
    assert.equal(start.toISO({ includeOffset: false }), '2026-06-11T00:00:00.000')
  })

  test('suit le réglage en mois', ({ assert }) => {
    catalogueConfig.newProductWindowMonths = 12

    const start = newProductWindowStart(DateTime.fromISO('2026-12-11T15:30:00'))
    assert.equal(start.toISODate(), '2025-12-11')
  })

  test('sans date fournie : part de maintenant', ({ assert }) => {
    const expected = DateTime.now().minus({ months: configured }).startOf('day')
    assert.equal(newProductWindowStart().toISODate(), expected.toISODate())
  })
})
