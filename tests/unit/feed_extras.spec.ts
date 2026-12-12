import { test } from '@japa/runner'
import {
  compactFeedNode,
  compactFeedValue,
  feedExtras,
  feedExtrasHash,
  isEmptyFeedValue,
} from '#shared/helpers/feed_extras'
import type { ProductFeedExtras } from '#shared/types/supplier_feed'

const EXTRAS: ProductFeedExtras = {
  product: { master_id: '1', themes: 'Noël' },
  variants: { 'A-1': { variant_id: '9' } },
  positions: { FRONT: { rotation: 90 } },
}

test.group('feed_extras — valeurs vides', () => {
  test('isEmptyFeedValue : null, undefined, blanc, liste et objet vides', ({ assert }) => {
    const empty = [null, undefined, '', ' \t ', [], {}]
    assert.isTrue(empty.every(isEmptyFeedValue))
    const filled = ['x', 0, false, [0], { a: null }]
    assert.isTrue(filled.every((value) => !isEmptyFeedValue(value)))
  })

  test('compactFeedValue : nettoie en profondeur, undefined si tout est vide', ({ assert }) => {
    assert.deepEqual(compactFeedValue([{ a: null, b: 'x' }, { c: '' }, null, 3]), [{ b: 'x' }, 3])
    assert.isUndefined(compactFeedValue({ a: [{ b: null }], c: ' ' }))
    assert.equal(compactFeedValue('\tbrut '), '\tbrut ')
    assert.equal(compactFeedValue(0), 0)
    assert.equal(compactFeedValue(false), false)
  })

  test('compactFeedNode : retire les clés vides, garde zéro et faux', ({ assert }) => {
    assert.deepEqual(compactFeedNode({ a: null, b: 0, c: false, d: {}, e: { f: [] } }), {
      b: 0,
      c: false,
    })
  })
})

test.group('feed_extras — soustraction', () => {
  test('feedExtras : garde les clés absentes de la liste, sans valeur vide', ({ assert }) => {
    const node = { sku: 'A-1', gtin: '123', variant_id: '9', release_date: '', plc: null }
    assert.deepEqual(feedExtras(node, ['sku', 'gtin']), { variant_id: '9' })
  })

  test('feedExtras : une clé inconnue du flux entre seule dans les extras', ({ assert }) => {
    const node = { sku: 'A-1', brand_new_field: { level: 'gold' } }
    assert.deepEqual(feedExtras(node, ['sku']), { brand_new_field: { level: 'gold' } })
  })

  test('feedExtras : une clé promue en colonne en sort dès qu’elle est listée', ({ assert }) => {
    const node = { sku: 'A-1', variant_id: '9' }
    assert.deepEqual(feedExtras(node, ['sku', 'variant_id']), {})
  })
})

test.group('feed_extras — empreinte', () => {
  test('feedExtrasHash : sha256 hexadécimal, indépendant de l’ordre des clés', ({ assert }) => {
    const reordered: ProductFeedExtras = {
      positions: { FRONT: { rotation: 90 } },
      variants: { 'A-1': { variant_id: '9' } },
      product: { themes: 'Noël', master_id: '1' },
    }
    assert.match(feedExtrasHash(EXTRAS), /^[0-9a-f]{64}$/)
    assert.equal(feedExtrasHash(reordered), feedExtrasHash(EXTRAS))
  })

  test('feedExtrasHash : une valeur modifiée change l’empreinte', ({ assert }) => {
    const changed = { ...EXTRAS, positions: { FRONT: { rotation: 180 } } }
    assert.notEqual(feedExtrasHash(changed), feedExtrasHash(EXTRAS))
  })
})
