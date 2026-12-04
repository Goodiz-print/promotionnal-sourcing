import { test } from '@japa/runner'
import { isBackgroundRequest, isSameSessionState } from '#shared/helpers/session'

test.group('Session — requêtes de fond', () => {
  test('les routes du temps réel sont des requêtes de fond', ({ assert }) => {
    assert.isTrue(isBackgroundRequest('/__transmit/subscribe'))
    assert.isTrue(isBackgroundRequest('/__transmit/events?uid=1'))
  })

  test('une page ou une action ne l’est pas', ({ assert }) => {
    assert.isFalse(isBackgroundRequest('/fr/products'))
    assert.isFalse(isBackgroundRequest('/api/__transmit/subscribe'))
    assert.isFalse(isBackgroundRequest('/__transmit'))
  })

  test('deux relevés identiques de la session, même imbriqués', ({ assert }) => {
    assert.isTrue(
      isSameSessionState({ auth: 3, cart: { ids: [1, 2] } }, { auth: 3, cart: { ids: [1, 2] } })
    )
    assert.isTrue(isSameSessionState({}, {}))
  })

  test('une clé ajoutée, retirée ou modifiée fait un relevé différent', ({ assert }) => {
    assert.isFalse(isSameSessionState({ auth: 3 }, { auth: 3, csrf: 'x' }))
    assert.isFalse(isSameSessionState({ auth: 3 }, {}))
    assert.isFalse(isSameSessionState({ cart: { ids: [1] } }, { cart: { ids: [1, 2] } }))
  })
})
