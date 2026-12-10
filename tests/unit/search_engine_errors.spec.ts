import { test } from '@japa/runner'
import { isIndexNotFoundError } from '#shared/helpers/search_engine_errors'

test.group('isIndexNotFoundError', () => {
  test('reconnaît le code index_not_found porté par la cause', ({ assert }) => {
    const error = new Error('not found', { cause: { code: 'index_not_found' } })
    assert.isTrue(isIndexNotFoundError(error))
  })

  test('refuse un autre code, une erreur sans cause ou une valeur quelconque', ({ assert }) => {
    assert.isFalse(isIndexNotFoundError(new Error('x', { cause: { code: 'invalid_api_key' } })))
    assert.isFalse(isIndexNotFoundError(new Error('fetch failed')))
    assert.isFalse(isIndexNotFoundError(new Error('x', { cause: 'index_not_found' })))
    assert.isFalse(isIndexNotFoundError(null))
    assert.isFalse(isIndexNotFoundError('index_not_found'))
  })
})
