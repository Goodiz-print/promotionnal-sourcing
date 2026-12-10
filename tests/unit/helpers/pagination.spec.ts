import { test } from '@japa/runner'
import { pageQuery, parsePageParam, toPaginated } from '#shared/helpers/pagination'

test.group('parsePageParam', () => {
  test('lit un entier positif', ({ assert }) => {
    assert.equal(parsePageParam('3'), 3)
    assert.equal(parsePageParam(2), 2)
  })

  test('retombe sur la première page pour toute valeur invalide', ({ assert }) => {
    for (const raw of [undefined, null, '', 'abc', '0', '-4', '1.5x', {}]) {
      assert.equal(parsePageParam(raw), 1, `valeur ${JSON.stringify(raw)}`)
    }
  })
})

test.group('pageQuery', () => {
  test('n’ajoute pas `page` sur la première page : URL propre', ({ assert }) => {
    assert.deepEqual(pageQuery({ status: 'sent' }, 1), { status: 'sent' })
  })

  test('conserve les filtres et ajoute `page` ensuite', ({ assert }) => {
    assert.deepEqual(pageQuery({ status: 'sent' }, 3), { status: 'sent', page: 3 })
    assert.deepEqual(pageQuery({}, 2), { page: 2 })
  })
})

test.group('toPaginated', () => {
  test('transforme les lignes et réduit les métadonnées', ({ assert }) => {
    const paginator = {
      all: () => [1, 2],
      total: '42',
      perPage: 20,
      currentPage: 2,
      lastPage: 3,
    }

    assert.deepEqual(
      toPaginated(paginator, (n) => n * 10),
      { data: [10, 20], meta: { total: 42, perPage: 20, currentPage: 2, lastPage: 3 } }
    )
  })

  test('une liste vide garde au moins une page', ({ assert }) => {
    const empty = { all: () => [], total: 0, perPage: 20, currentPage: 1, lastPage: 0 }

    assert.equal(toPaginated(empty, String).meta.lastPage, 1)
  })
})
