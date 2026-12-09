import { test } from '@japa/runner'
import {
  elapsedMs,
  requestLogLevel,
  routeLabel,
  serverTimingHeader,
} from '#shared/helpers/request_timing'

test.group('Durée des requêtes — niveau de log', () => {
  test('une requête routée sous le seuil est en info', ({ assert }) => {
    assert.equal(requestLogLevel({ durationMs: 120, slowRequestMs: 1000, routed: true }), 'info')
  })

  test('à partir du seuil, la requête est en warn', ({ assert }) => {
    assert.equal(requestLogLevel({ durationMs: 1000, slowRequestMs: 1000, routed: true }), 'warn')
    assert.equal(requestLogLevel({ durationMs: 2500, slowRequestMs: 1000, routed: true }), 'warn')
  })

  test('une requête non routée rapide n’est pas loguée', ({ assert }) => {
    assert.isNull(requestLogLevel({ durationMs: 3, slowRequestMs: 1000, routed: false }))
  })

  test('une requête non routée lente est en warn', ({ assert }) => {
    assert.equal(requestLogLevel({ durationMs: 1500, slowRequestMs: 1000, routed: false }), 'warn')
  })
})

test.group('Durée des requêtes — libellé de route', () => {
  test('le nom de la route est préféré', ({ assert }) => {
    assert.equal(
      routeLabel({ name: 'products.show', pattern: '/:locale/products/:id' }),
      'products.show'
    )
  })

  test('sans nom, le motif de la route (jamais l’URL réelle)', ({ assert }) => {
    assert.equal(routeLabel({ pattern: '/__transmit/events' }), '/__transmit/events')
    assert.equal(routeLabel({ name: '', pattern: '/a/:id' }), '/a/:id')
  })

  test('sans route, null', ({ assert }) => {
    assert.isNull(routeLabel(undefined))
  })
})

test.group('Durée des requêtes — calcul et en-tête', () => {
  test('convertit des nanosecondes en millisecondes arrondies au dixième (inférieur)', ({
    assert,
  }) => {
    assert.equal(elapsedMs(0n, 12_345_678n), 12.3)
    assert.equal(elapsedMs(1_000n, 1_000n), 0)
    assert.equal(elapsedMs(5_000_000_000n, 7_500_000_000n), 2500)
  })

  test('formate l’en-tête Server-Timing', ({ assert }) => {
    assert.equal(serverTimingHeader(12.3), 'app;desc="Application";dur=12.3')
  })
})
