import { test } from '@japa/runner'
import { isTypingContinuation, searchSessionKey } from '#shared/helpers/search_events'

test.group('Journal des recherches — helpers', () => {
  test('un terme qui prolonge le précédent est une continuation', ({ assert }) => {
    assert.isTrue(isTypingContinuation('sty', 'stylo'))
    assert.isTrue(isTypingContinuation('stylo', 'stylo bille'))
  })

  test('un terme raccourci (correction) est aussi une continuation', ({ assert }) => {
    assert.isTrue(isTypingContinuation('stylo bille', 'stylo'))
  })

  test('un terme identique, différent ou absent n’en est pas une', ({ assert }) => {
    assert.isFalse(isTypingContinuation('stylo', 'stylo'))
    assert.isFalse(isTypingContinuation('stylo', 'mug'))
    assert.isFalse(isTypingContinuation(null, 'mug'))
    assert.isFalse(isTypingContinuation('mug', null))
    assert.isFalse(isTypingContinuation('', 'mug'))
  })

  test('searchSessionKey donne une empreinte stable qui ne révèle pas la session', ({ assert }) => {
    const key = searchSessionKey('session-abc')

    assert.match(key!, /^[0-9a-f]{64}$/)
    assert.equal(key, searchSessionKey('session-abc'))
    assert.notEqual(key, searchSessionKey('session-abd'))
    assert.notInclude(key!, 'session-abc')
  })

  test('searchSessionKey : pas de session, pas d’empreinte', ({ assert }) => {
    assert.isNull(searchSessionKey(null))
    assert.isNull(searchSessionKey(undefined))
    assert.isNull(searchSessionKey(''))
  })
})
