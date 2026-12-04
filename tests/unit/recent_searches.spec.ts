import { test } from '@japa/runner'
import {
  addRecentSearch,
  mergeRecentSearches,
  parseRecentSearches,
  toSearchTerms,
} from '#shared/helpers/recent_searches'
import { SEARCH_SUGGESTION_LIMIT } from '#shared/types/search_suggestion'

test.group('Recherches récentes — helpers', () => {
  test('toSearchTerms ne garde que des termes propres et distincts', ({ assert }) => {
    assert.deepEqual(toSearchTerms([' mug  bleu ', 'mug bleu', 4, null, '', 'gourde']), [
      'mug bleu',
      'gourde',
    ])
    assert.deepEqual(toSearchTerms(undefined), [])
    assert.deepEqual(toSearchTerms('mug'), [])
    assert.deepEqual(toSearchTerms({ 0: 'mug' }), [])
  })

  test('parseRecentSearches relit une liste de termes', ({ assert }) => {
    assert.deepEqual(parseRecentSearches(JSON.stringify(['mug bleu', 'gourde'])), [
      'mug bleu',
      'gourde',
    ])
  })

  test('parseRecentSearches ignore une valeur absente, corrompue ou d’une autre forme', ({
    assert,
  }) => {
    assert.deepEqual(parseRecentSearches(null), [])
    assert.deepEqual(parseRecentSearches(''), [])
    assert.deepEqual(parseRecentSearches('{not json'), [])
    assert.deepEqual(parseRecentSearches(JSON.stringify({ term: 'mug' })), [])
    assert.deepEqual(parseRecentSearches(JSON.stringify(['mug', 3, null, '  ', ' mug '])), ['mug'])
  })

  test('parseRecentSearches borne le nombre et la longueur des termes', ({ assert }) => {
    const stored = Array.from({ length: 12 }, (_, index) => `terme ${index}`)
    assert.lengthOf(parseRecentSearches(JSON.stringify(stored)), SEARCH_SUGGESTION_LIMIT)
    assert.lengthOf(parseRecentSearches(JSON.stringify(['a'.repeat(500)]))[0], 200)
  })

  test('addRecentSearch place le terme en tête, sans doublon', ({ assert }) => {
    assert.deepEqual(addRecentSearch(['gourde', 'mug'], ' stylo  bille '), [
      'stylo bille',
      'gourde',
      'mug',
    ])
    assert.deepEqual(addRecentSearch(['gourde', 'Mug'], 'mug'), ['mug', 'gourde'])
  })

  test('addRecentSearch borne la liste et ignore un terme vide', ({ assert }) => {
    const recent = ['a', 'b', 'c', 'd', 'e']
    assert.deepEqual(addRecentSearch(recent, 'f'), ['f', 'a', 'b', 'c', 'd'])
    assert.deepEqual(addRecentSearch(recent, 'f', 2), ['f', 'a'])
    assert.deepEqual(addRecentSearch(recent, '   '), recent)
    assert.notStrictEqual(addRecentSearch(recent, ''), recent)
  })

  test('mergeRecentSearches place les recherches en attente devant celles du journal', ({
    assert,
  }) => {
    // `pending` : la plus récente d'abord, comme la liste affichée.
    assert.deepEqual(mergeRecentSearches(['gourde', 'mug'], ['stylo', 'carnet']), [
      'stylo',
      'carnet',
      'gourde',
      'mug',
    ])
    // Déjà au journal : pas de doublon, le terme remonte.
    assert.deepEqual(mergeRecentSearches(['gourde', 'mug'], ['mug']), ['mug', 'gourde'])
    assert.deepEqual(mergeRecentSearches(['gourde'], []), ['gourde'])
    assert.deepEqual(mergeRecentSearches(['a', 'b', 'c'], ['d'], 2), ['d', 'a'])
  })

  test('mergeRecentSearches ne modifie pas ses entrées', ({ assert }) => {
    const fromServer = ['gourde']
    const pending = ['stylo', 'carnet']
    mergeRecentSearches(fromServer, pending)
    assert.deepEqual(fromServer, ['gourde'])
    assert.deepEqual(pending, ['stylo', 'carnet'])
  })
})
