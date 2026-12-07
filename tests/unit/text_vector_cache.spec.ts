import { test } from '@japa/runner'
import TextVectorCache from '#services/image_embedding/text_vector_cache'

test.group('TextVectorCache', () => {
  test('rend le vecteur mis en cache, undefined sinon', ({ assert }) => {
    const cache = new TextVectorCache()
    cache.set('m:gourde', [1, 0])

    assert.deepEqual(cache.get('m:gourde'), [1, 0])
    assert.isUndefined(cache.get('m:stylo'))
  })

  test('une entrée expirée est retirée', ({ assert }) => {
    const cache = new TextVectorCache(10, 1000)
    cache.set('m:gourde', [1, 0], 0)

    assert.deepEqual(cache.get('m:gourde', 999), [1, 0])
    assert.isUndefined(cache.get('m:gourde', 1000))
    assert.equal(cache.size, 0)
  })

  test('taille bornée : la plus ancienne entrée est évincée, une réécriture rajeunit', ({
    assert,
  }) => {
    const cache = new TextVectorCache(2)
    cache.set('a', [1])
    cache.set('b', [2])
    cache.set('a', [3])
    cache.set('c', [4])

    assert.isUndefined(cache.get('b'))
    assert.deepEqual(cache.get('a'), [3])
    assert.deepEqual(cache.get('c'), [4])
    assert.equal(cache.size, 2)
  })

  test('clear vide le cache', ({ assert }) => {
    const cache = new TextVectorCache()
    cache.set('a', [1])
    cache.clear()

    assert.equal(cache.size, 0)
  })
})
