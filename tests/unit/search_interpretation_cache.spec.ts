import { test } from '@japa/runner'
import SearchInterpretationCache from '#services/search/search_interpretation_cache'
import type { SearchInterpretation } from '#shared/types/search_interpretation'

const interpretation = (term: string): SearchInterpretation => ({
  term,
  suggestedTerms: [],
  filters: {
    categoryId: null,
    priceMax: 2,
    moqMax: null,
    leadTimeMax: null,
    originZones: [],
    attributeValueIds: [],
    certificationIds: [],
    markingTechniqueIds: [],
    ecoOnly: false,
  },
})

test.group('SearchInterpretationCache', () => {
  test('rend ce qui a été mis en cache, rien pour une clé inconnue', ({ assert }) => {
    const cache = new SearchInterpretationCache()
    cache.set('fr:mug pas cher', interpretation('mug'))

    assert.deepEqual(cache.get('fr:mug pas cher'), interpretation('mug'))
    assert.isUndefined(cache.get('en:mug pas cher'))
  })

  test('une entrée expire après sa durée de vie', ({ assert }) => {
    const cache = new SearchInterpretationCache(10, 1000)
    cache.set('k', interpretation('mug'), 5000)

    assert.isDefined(cache.get('k', 5999))
    assert.isUndefined(cache.get('k', 6000))
    assert.equal(cache.size, 0)
  })

  test('la plus ancienne entrée est évincée quand le cache est plein', ({ assert }) => {
    const cache = new SearchInterpretationCache(2)
    cache.set('a', interpretation('a'))
    cache.set('b', interpretation('b'))
    // Réécrire `a` la rajeunit : c'est `b` qui partira.
    cache.set('a', interpretation('a2'))
    cache.set('c', interpretation('c'))

    assert.equal(cache.size, 2)
    assert.isUndefined(cache.get('b'))
    assert.equal(cache.get('a')!.term, 'a2')
    assert.equal(cache.get('c')!.term, 'c')
  })

  test('clear vide le cache', ({ assert }) => {
    const cache = new SearchInterpretationCache()
    cache.set('a', interpretation('a'))
    cache.clear()
    assert.equal(cache.size, 0)
    assert.isUndefined(cache.get('a'))
  })
})
