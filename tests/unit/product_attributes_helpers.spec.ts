import { test } from '@japa/runner'
import {
  MAX_NUMBER_ATTRIBUTE_VALUE,
  MAX_TEXT_ATTRIBUTE_LENGTH,
  attributesInputOf,
  categoryIdFromFormQuery,
  hasAttributesInput,
  isValidScalarValue,
  scalarDisplayLabel,
  scalarValueField,
  scalarValueOf,
  upsertScalarAttribute,
} from '#shared/helpers/product_attributes'

test.group('Attributs produit — valeurs scalaires', () => {
  test('scalarValueField : nombre, oui / non, texte ; rien pour une liste', ({ assert }) => {
    assert.equal(scalarValueField('number'), 'valueNumber')
    assert.equal(scalarValueField('boolean'), 'valueBoolean')
    assert.equal(scalarValueField('string'), 'valueString')
    assert.isNull(scalarValueField('enum'))
  })

  test('scalarValueOf lit la valeur du type demandé, `null` si absente', ({ assert }) => {
    const input = { attributeId: 1, valueNumber: 250, valueBoolean: null, valueString: 'x' }
    assert.equal(scalarValueOf('number', input), 250)
    assert.isNull(scalarValueOf('boolean', input))
    assert.equal(scalarValueOf('string', input), 'x')
  })

  test('scalarValueOf garde le zéro (une valeur nulle reste une valeur)', ({ assert }) => {
    assert.equal(scalarValueOf('number', { attributeId: 1, valueNumber: 0 }), 0)
    assert.equal(scalarValueOf('boolean', { attributeId: 1, valueBoolean: false }), false)
  })

  test('isValidScalarValue : bornes du nombre, oui / non, texte non vide', ({ assert }) => {
    assert.isTrue(isValidScalarValue('number', 0))
    assert.isTrue(isValidScalarValue('number', MAX_NUMBER_ATTRIBUTE_VALUE))
    assert.isFalse(isValidScalarValue('number', -1))
    assert.isFalse(isValidScalarValue('number', MAX_NUMBER_ATTRIBUTE_VALUE + 1))
    assert.isFalse(isValidScalarValue('number', Number.NaN))
    assert.isTrue(isValidScalarValue('boolean', false))
    assert.isFalse(isValidScalarValue('boolean', 'yes' as unknown as boolean))
    assert.isTrue(isValidScalarValue('string', 'Papier recyclé'))
    assert.isFalse(isValidScalarValue('string', '   '))
    assert.isFalse(isValidScalarValue('string', 'x'.repeat(MAX_TEXT_ATTRIBUTE_LENGTH + 1)))
  })

  test('scalarDisplayLabel : nombre sans zéros décimaux, texte tel quel, sinon `null`', ({
    assert,
  }) => {
    assert.equal(scalarDisplayLabel('250.00', null), '250')
    assert.equal(scalarDisplayLabel('12.50', null), '12.5')
    assert.equal(scalarDisplayLabel(null, 'Bille'), 'Bille')
    assert.isNull(scalarDisplayLabel(null, null))
  })
})

test.group('Attributs produit — saisie du formulaire', () => {
  test('upsertScalarAttribute remplace l’entrée d’un même attribut', ({ assert }) => {
    const first = upsertScalarAttribute([], 7, { valueNumber: 80 })
    const second = upsertScalarAttribute(first, 7, { valueNumber: 120 })
    assert.deepEqual(second, [
      { attributeId: 7, valueNumber: 120, valueBoolean: null, valueString: null },
    ])
  })

  test('upsertScalarAttribute retire l’entrée quand la valeur est vide', ({ assert }) => {
    const filled = upsertScalarAttribute([], 7, { valueBoolean: true })
    assert.deepEqual(upsertScalarAttribute(filled, 7, { valueBoolean: null }), [])
  })

  test('upsertScalarAttribute garde les autres attributs', ({ assert }) => {
    const inputs = upsertScalarAttribute([], 1, { valueString: 'a' })
    const next = upsertScalarAttribute(inputs, 2, { valueNumber: 3 })
    assert.lengthOf(next, 2)
    assert.deepInclude(next, {
      attributeId: 1,
      valueNumber: null,
      valueBoolean: null,
      valueString: 'a',
    })
  })

  test('hasAttributesInput : absent = inchangé, présent même vide = à remplacer', ({ assert }) => {
    assert.isFalse(hasAttributesInput({}))
    assert.isTrue(hasAttributesInput({ attributeValueIds: [] }))
    assert.isTrue(hasAttributesInput({ attributeScalars: [] }))
  })

  test('attributesInputOf complète les listes absentes par un tableau vide', ({ assert }) => {
    assert.deepEqual(attributesInputOf({ attributeValueIds: [4] }), { valueIds: [4], scalars: [] })
    assert.deepEqual(attributesInputOf({}), { valueIds: [], scalars: [] })
  })

  test('categoryIdFromFormQuery : absent = repli, vide ou invalide = aucune catégorie', ({
    assert,
  }) => {
    assert.equal(categoryIdFromFormQuery(undefined, 9), 9)
    assert.equal(categoryIdFromFormQuery(undefined, null), null)
    assert.equal(categoryIdFromFormQuery('12', 9), 12)
    assert.isNull(categoryIdFromFormQuery('', 9))
    assert.isNull(categoryIdFromFormQuery('abc', 9))
    assert.isNull(categoryIdFromFormQuery('-3', 9))
  })
})
