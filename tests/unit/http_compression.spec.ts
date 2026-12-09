import { test } from '@japa/runner'
import { isExcludedFromCompression } from '#shared/helpers/http_compression'

test.group('isExcludedFromCompression', () => {
  test('exclut toutes les routes du temps réel', ({ assert }) => {
    assert.isTrue(isExcludedFromCompression('/__transmit/events?uid=abc', undefined))
    assert.isTrue(isExcludedFromCompression('/__transmit/subscribe', 'application/json'))
  })

  test('exclut un flux SSE, quelle que soit son URL', ({ assert }) => {
    assert.isTrue(isExcludedFromCompression('/fr/flux', 'text/event-stream'))
    assert.isTrue(isExcludedFromCompression('/fr/flux', 'Text/Event-Stream; charset=utf-8'))
  })

  test('laisse passer les pages, le JSON Inertia et les assets', ({ assert }) => {
    assert.isFalse(isExcludedFromCompression('/fr', 'text/html; charset=utf-8'))
    assert.isFalse(isExcludedFromCompression('/fr/catalogue', 'application/json'))
    assert.isFalse(isExcludedFromCompression('/assets/app-abc.js', 'text/javascript'))
  })

  test("laisse le filtre par défaut décider quand le type n'est pas une chaîne", ({ assert }) => {
    assert.isFalse(isExcludedFromCompression('/fr', undefined))
    assert.isFalse(isExcludedFromCompression('/fr', 42))
    assert.isFalse(isExcludedFromCompression('/fr', ['text/event-stream']))
  })

  test('ne confond pas un chemin qui contient seulement le préfixe', ({ assert }) => {
    assert.isFalse(isExcludedFromCompression('/fr/__transmit/events', 'text/html'))
  })
})
