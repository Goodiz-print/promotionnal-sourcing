import { test } from '@japa/runner'
import { compareCodeUnits, moveItem, pickDefined, toArray } from '#shared/helpers/collections'

test.group('toArray', () => {
  test('garde un tableau tel quel', ({ assert }) => {
    assert.deepEqual(toArray(['1', '2']), ['1', '2'])
  })

  test('enveloppe une valeur unique, même falsy', ({ assert }) => {
    assert.deepEqual(toArray('3'), ['3'])
    assert.deepEqual(toArray(''), [''])
    assert.deepEqual(toArray(null), [null])
  })

  test('renvoie une liste vide si absent', ({ assert }) => {
    assert.deepEqual(toArray(undefined), [])
  })
})

test.group('compareCodeUnits', () => {
  test('renvoie -1, 0 ou 1 selon l’ordre', ({ assert }) => {
    assert.equal(compareCodeUnits('a', 'b'), -1)
    assert.equal(compareCodeUnits('b', 'b'), 0)
    assert.equal(compareCodeUnits('c', 'b'), 1)
  })

  test('trie par code UTF-16, majuscules avant minuscules, sans locale', ({ assert }) => {
    assert.deepEqual(['b', 'B', 'a', 'é'].sort(compareCodeUnits), ['B', 'a', 'b', 'é'])
  })
})

test.group('pickDefined', () => {
  test('garde les clés définies, null compris, écarte undefined', ({ assert }) => {
    const source: { a?: number | null; b?: string | null; c?: boolean } = { a: null, b: 'x' }
    assert.deepEqual(pickDefined(source, ['a', 'b', 'c']), { a: null, b: 'x' })
    assert.notProperty(pickDefined(source, ['a', 'b', 'c']), 'c')
  })

  test('ignore les clés non demandées', ({ assert }) => {
    assert.deepEqual(pickDefined({ a: 1, b: 2 }, ['a']), { a: 1 })
    assert.deepEqual(pickDefined({ a: 1 }, []), {})
  })
})

test.group('moveItem', () => {
  test('monte un élément d’un cran', ({ assert }) => {
    assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 'up'), ['a', 'c', 'b'])
  })

  test('descend un élément d’un cran', ({ assert }) => {
    assert.deepEqual(moveItem(['a', 'b', 'c'], 0, 'down'), ['b', 'a', 'c'])
  })

  test('renvoie null en bout de liste', ({ assert }) => {
    assert.isNull(moveItem(['a', 'b'], 0, 'up'))
    assert.isNull(moveItem(['a', 'b'], 1, 'down'))
    assert.isNull(moveItem(['a'], 0, 'down'))
  })

  test('renvoie null pour un indice hors liste', ({ assert }) => {
    assert.isNull(moveItem(['a', 'b'], -1, 'down'))
    assert.isNull(moveItem(['a', 'b'], 2, 'up'))
    assert.isNull(moveItem([], 0, 'up'))
  })

  test('ne modifie pas la liste d’origine', ({ assert }) => {
    const items = ['a', 'b', 'c']
    moveItem(items, 1, 'up')
    assert.deepEqual(items, ['a', 'b', 'c'])
  })
})
