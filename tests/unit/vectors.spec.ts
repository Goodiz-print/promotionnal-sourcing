import { test } from '@japa/runner'
import {
  combineVectors,
  cosineSimilarity,
  isVector,
  normalizeVector,
  vectorNorm,
} from '#shared/helpers/vectors'

test.group('Helpers vecteurs', () => {
  test('vectorNorm : norme euclidienne', ({ assert }) => {
    assert.equal(vectorNorm([3, 4]), 5)
    assert.equal(vectorNorm([]), 0)
  })

  test('normalizeVector : norme 1, vecteur nul inchangé', ({ assert }) => {
    assert.deepEqual(normalizeVector([3, 4]), [0.6, 0.8])
    assert.deepEqual(normalizeVector([0, 0]), [0, 0])
  })

  test('isVector : dimension et nombres finis exigés', ({ assert }) => {
    assert.isTrue(isVector([1, 2, 3], 3))
    assert.isFalse(isVector([1, 2], 3))
    assert.isFalse(isVector([1, Number.NaN, 3], 3))
    assert.isFalse(isVector([1, '2', 3], 3))
    assert.isFalse(isVector('1,2,3', 3))
    assert.isFalse(isVector(null, 3))
  })

  test('combineVectors : poids 0 rend la base, poids 1 l’autre, normalisés', ({ assert }) => {
    assert.deepEqual(combineVectors([2, 0], [0, 5], 0), [1, 0])
    assert.deepEqual(combineVectors([2, 0], [0, 5], 1), [0, 1])
  })

  test('combineVectors : le poids ne dépend pas des normes d’origine', ({ assert }) => {
    const combined = combineVectors([10, 0], [0, 0.1], 0.5)
    assert.closeTo(combined[0], Math.SQRT1_2, 1e-9)
    assert.closeTo(combined[1], Math.SQRT1_2, 1e-9)
    assert.closeTo(vectorNorm(combined), 1, 1e-9)
  })

  test('combineVectors : le résultat penche du côté du poids le plus fort', ({ assert }) => {
    const combined = combineVectors([1, 0], [0, 1], 0.25)
    assert.isAbove(combined[0], combined[1])
    assert.closeTo(vectorNorm(combined), 1, 1e-9)
  })

  test('combineVectors : poids hors bornes ramené dans [0, 1]', ({ assert }) => {
    assert.deepEqual(combineVectors([1, 0], [0, 1], -3), [1, 0])
    assert.deepEqual(combineVectors([1, 0], [0, 1], 7), [0, 1])
    assert.deepEqual(combineVectors([1, 0], [0, 1], Number.NaN), [1, 0])
  })

  test('combineVectors : dimensions différentes, la base seule est gardée', ({ assert }) => {
    assert.deepEqual(combineVectors([0, 2], [1, 0, 0], 0.5), [0, 1])
  })

  test('cosineSimilarity : 1 pour deux vecteurs colinéaires, 0 pour orthogonaux ou nuls', ({
    assert,
  }) => {
    assert.closeTo(cosineSimilarity([1, 2], [2, 4]), 1, 1e-9)
    assert.equal(cosineSimilarity([1, 0], [0, 1]), 0)
    assert.equal(cosineSimilarity([0, 0], [1, 1]), 0)
    assert.equal(cosineSimilarity([1, 0], [1, 0, 0]), 0)
  })
})
