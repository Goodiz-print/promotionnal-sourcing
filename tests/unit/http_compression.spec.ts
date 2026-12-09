import { test } from '@japa/runner'
import { isExcludedFromCompression, weakenEtag } from '#shared/helpers/http_compression'
import type { CompressionCandidate } from '#shared/types/http_compression'

/** Réponse 200 ordinaire, modifiée champ par champ dans chaque cas. */
function candidate(fields: Partial<CompressionCandidate>): CompressionCandidate {
  return {
    url: '/fr',
    contentType: 'text/html',
    statusCode: 200,
    contentRange: undefined,
    ...fields,
  }
}

test.group('isExcludedFromCompression', () => {
  test('exclut toutes les routes du temps réel', ({ assert }) => {
    assert.isTrue(
      isExcludedFromCompression(
        candidate({ url: '/__transmit/events?uid=abc', contentType: undefined })
      )
    )
    assert.isTrue(
      isExcludedFromCompression(
        candidate({ url: '/__transmit/subscribe', contentType: 'application/json' })
      )
    )
  })

  test('exclut un flux SSE, quelle que soit son URL', ({ assert }) => {
    assert.isTrue(isExcludedFromCompression(candidate({ contentType: 'text/event-stream' })))
    assert.isTrue(
      isExcludedFromCompression(candidate({ contentType: 'Text/Event-Stream; charset=utf-8' }))
    )
  })

  test('exclut une réponse partielle (206 ou Content-Range)', ({ assert }) => {
    assert.isTrue(isExcludedFromCompression(candidate({ statusCode: 206 })))
    assert.isTrue(isExcludedFromCompression(candidate({ contentRange: 'bytes */1994' })))
  })

  test('laisse passer les pages, le JSON Inertia et les assets', ({ assert }) => {
    assert.isFalse(
      isExcludedFromCompression(candidate({ contentType: 'text/html; charset=utf-8' }))
    )
    assert.isFalse(
      isExcludedFromCompression(
        candidate({ url: '/fr/catalogue', contentType: 'application/json' })
      )
    )
    assert.isFalse(
      isExcludedFromCompression(
        candidate({ url: '/assets/app-abc.js', contentType: 'text/javascript' })
      )
    )
  })

  test("laisse le filtre par défaut décider quand le type n'est pas une chaîne", ({ assert }) => {
    assert.isFalse(isExcludedFromCompression(candidate({ contentType: undefined })))
    assert.isFalse(isExcludedFromCompression(candidate({ contentType: 42 })))
    assert.isFalse(isExcludedFromCompression(candidate({ contentType: ['text/event-stream'] })))
  })

  test('ne confond pas un chemin qui contient seulement le préfixe', ({ assert }) => {
    assert.isFalse(isExcludedFromCompression(candidate({ url: '/fr/__transmit/events' })))
  })
})

test.group('weakenEtag', () => {
  test('affaiblit un ETag fort', ({ assert }) => {
    assert.equal(weakenEtag('"abc"'), 'W/"abc"')
  })

  test('rend tel quel un ETag déjà faible ou absent', ({ assert }) => {
    assert.equal(weakenEtag('W/"abc"'), 'W/"abc"')
    assert.isUndefined(weakenEtag(undefined))
  })
})
