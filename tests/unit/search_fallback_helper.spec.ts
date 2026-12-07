import { test } from '@japa/runner'
import {
  needsSearchFallback,
  suggestedCategories,
  topCategories,
} from '#shared/helpers/search_fallback'
import { SEARCH_FEW_RESULTS } from '#shared/types/search_fallback'

test.group('Zéro résultat — helpers', () => {
  test('needsSearchFallback : terme, première page, peu de résultats', ({ assert }) => {
    assert.isTrue(needsSearchFallback({ search: 'mug' }, 1, 0))
    assert.isTrue(needsSearchFallback({ search: 'mug' }, 1, SEARCH_FEW_RESULTS))
    assert.isFalse(needsSearchFallback({ search: 'mug' }, 1, SEARCH_FEW_RESULTS + 1))
    assert.isFalse(needsSearchFallback({ search: 'mug' }, 2, 0))
    assert.isFalse(needsSearchFallback({ search: null }, 1, 0))
  })

  test('topCategories trie par nombre de produits et borne la liste', ({ assert }) => {
    assert.deepEqual(topCategories({ '7': 3, '12': 40, '9': 3, '2': 11 }, 3), [
      { categoryId: 12, count: 40 },
      { categoryId: 2, count: 11 },
      { categoryId: 7, count: 3 },
    ])
  })

  test('topCategories écarte les compteurs nuls et les clés invalides', ({ assert }) => {
    assert.deepEqual(topCategories({ '4': 0, 'abc': 5, '-1': 2, '1.5': 2, '6': 1 }, 5), [
      { categoryId: 6, count: 1 },
    ])
    assert.deepEqual(topCategories({}, 5), [])
  })

  test('suggestedCategories nomme les catégories, sans la catégorie courante', ({ assert }) => {
    const counts = [
      { categoryId: 12, count: 40 },
      { categoryId: 2, count: 11 },
      { categoryId: 7, count: 3 },
    ]
    assert.deepEqual(suggestedCategories(counts, { 12: 'Mugs', 2: 'Gourdes' }, 12), [
      { id: 2, name: 'Gourdes', count: 11 },
    ])
    assert.deepEqual(suggestedCategories(counts, { 12: 'Mugs' }, null), [
      { id: 12, name: 'Mugs', count: 40 },
    ])
  })
})
