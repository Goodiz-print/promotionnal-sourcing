import { test } from '@japa/runner'
import {
  MAX_PAGE,
  pageQuery,
  paginateClamped,
  parsePageParam,
  parseSearchParam,
  toPaginated,
} from '#shared/helpers/pagination'

test.group('parsePageParam', () => {
  test('lit un entier positif', ({ assert }) => {
    assert.equal(parsePageParam('3'), 3)
    assert.equal(parsePageParam(2), 2)
  })

  test('plafonne un numéro démesuré', ({ assert }) => {
    assert.equal(parsePageParam('99999999999999999999'), MAX_PAGE)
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

test.group('parseSearchParam', () => {
  test('rogne et ignore le vide ou les valeurs non textuelles', ({ assert }) => {
    assert.equal(parseSearchParam('  nord '), 'nord')
    assert.isNull(parseSearchParam('   '))
    assert.isNull(parseSearchParam(['a']))
    assert.isNull(parseSearchParam(undefined))
  })

  test('limite la longueur', ({ assert }) => {
    assert.lengthOf(parseSearchParam('x'.repeat(500))!, 100)
  })
})

test.group('paginateClamped', () => {
  /** Requête factice : 25 lignes, pages de 20. */
  function fakeQuery(total: number) {
    const calls: number[] = []
    const lastPage = Math.max(1, Math.ceil(total / 20))
    const query = {
      clone: () => query,
      paginate: async (page: number) => {
        calls.push(page)
        return { total, lastPage, currentPage: page }
      },
    }
    return { query, calls }
  }

  test('renvoie la page demandée quand elle existe', async ({ assert }) => {
    const { query } = fakeQuery(25)

    const page = await paginateClamped(query, 2, 20)

    assert.equal(page.currentPage, 2)
  })

  test('ramène une page trop haute à la dernière', async ({ assert }) => {
    const { query, calls } = fakeQuery(25)

    const page = await paginateClamped(query, 9, 20)

    assert.equal(page.currentPage, 2)
    assert.deepEqual(calls, [9, 2])
  })

  test('une liste vide ne relance pas de requête', async ({ assert }) => {
    const { query, calls } = fakeQuery(0)

    await paginateClamped(query, 4, 20)

    assert.deepEqual(calls, [4])
  })
})
