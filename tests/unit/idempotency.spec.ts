import { test } from '@japa/runner'
import { canonicalJson, idempotencyKey, textHash } from '#shared/helpers/idempotency'

test.group('idempotencyKey', () => {
  test('même entrées dans un ordre différent : même clé', ({ assert }) => {
    assert.equal(idempotencyKey({ a: 1, b: ['x', 'y'] }), idempotencyKey({ b: ['x', 'y'], a: 1 }))
  })

  test('une entrée modifiée change la clé', ({ assert }) => {
    assert.notEqual(idempotencyKey({ a: 1 }), idempotencyKey({ a: 2 }))
    assert.notEqual(idempotencyKey({ a: 'x' }), idempotencyKey({ a: 'y' }))
  })

  test('textHash est un sha256 hexadécimal stable', ({ assert }) => {
    assert.match(textHash('crayon'), /^[0-9a-f]{64}$/)
    assert.equal(textHash('crayon'), textHash('crayon'))
  })
})

test.group('canonicalJson', () => {
  test('trie les clés à toute profondeur, garde l’ordre des listes', ({ assert }) => {
    assert.equal(
      canonicalJson({ b: [{ z: 1, a: 2 }, 'x'], a: { d: null, c: true } }),
      '{"a":{"c":true,"d":null},"b":[{"a":2,"z":1},"x"]}'
    )
  })

  test('écarte les propriétés undefined, garde null', ({ assert }) => {
    assert.equal(canonicalJson({ a: undefined, b: null }), '{"b":null}')
  })

  test('sérialise les scalaires comme JSON.stringify', ({ assert }) => {
    assert.equal(canonicalJson('é"'), '"é\\""')
    assert.equal(canonicalJson(1.5), '1.5')
    assert.equal(canonicalJson(undefined), 'null')
  })
})
