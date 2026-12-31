import { test } from '@japa/runner'
import {
  hasSeveralValuesPerAttribute,
  selectedAxisValue,
  variantAxisValueRefs,
  withAxisValue,
  withoutDroppedAxisValues,
} from '#shared/helpers/product_variants'

/** Taille : valeurs 11 et 12. Couleur : 21. */
const SIZE = { values: [{ id: 11 }, { id: 12 }] }

test.group('product_variants — valeur d’un axe sur une déclinaison', () => {
  test('selectedAxisValue : la valeur retenue pour l’axe, en chaîne', ({ assert }) => {
    assert.equal(selectedAxisValue([21, 12], SIZE), '12')
  })

  test('selectedAxisValue : chaîne vide sans valeur de l’axe', ({ assert }) => {
    assert.equal(selectedAxisValue([21], SIZE), '')
    assert.equal(selectedAxisValue([], { values: [] }), '')
  })

  test('withAxisValue : remplace la valeur de l’axe, garde les autres axes', ({ assert }) => {
    assert.deepEqual(withAxisValue([21, 11], SIZE, '12'), [21, 12])
  })

  test('withAxisValue : ajoute la première valeur de l’axe', ({ assert }) => {
    assert.deepEqual(withAxisValue([21], SIZE, '11'), [21, 11])
  })

  test('withAxisValue : une saisie vide retire la valeur de l’axe', ({ assert }) => {
    assert.deepEqual(withAxisValue([21, 11], SIZE, ''), [21])
    assert.deepEqual(withAxisValue([21, 11], SIZE, null), [21])
  })
})

test.group('product_variants — règle d’écriture', () => {
  test('variantAxisValueRefs : ne garde que les valeurs d’un axe', ({ assert }) => {
    const refs = variantAxisValueRefs([
      { id: 11, attributeId: 1, isVariantAxis: true },
      { id: 31, attributeId: 3, isVariantAxis: false },
      { id: 21, attributeId: 2, isVariantAxis: true },
    ])
    assert.deepEqual(refs, [
      { id: 11, attributeId: 1 },
      { id: 21, attributeId: 2 },
    ])
  })

  test('variantAxisValueRefs : vide sans axe', ({ assert }) => {
    assert.deepEqual(variantAxisValueRefs([{ id: 31, attributeId: 3, isVariantAxis: false }]), [])
    assert.deepEqual(variantAxisValueRefs([]), [])
  })

  test('hasSeveralValuesPerAttribute : vrai dès deux valeurs d’un même attribut', ({ assert }) => {
    assert.isTrue(
      hasSeveralValuesPerAttribute([{ attributeId: 1 }, { attributeId: 2 }, { attributeId: 1 }])
    )
    assert.isFalse(hasSeveralValuesPerAttribute([{ attributeId: 1 }, { attributeId: 2 }]))
    assert.isFalse(hasSeveralValuesPerAttribute([]))
  })
})

test.group('product_variants — changement des axes proposés', () => {
  const COLOR = { id: 1, values: [{ id: 21 }] }
  const SIZE_AXIS = { id: 2, values: [{ id: 11 }, { id: 12 }] }

  test('withoutDroppedAxisValues : retire les valeurs d’un axe qui disparaît', ({ assert }) => {
    assert.deepEqual(withoutDroppedAxisValues([21, 12], [COLOR, SIZE_AXIS], [COLOR]), [21])
  })

  test('withoutDroppedAxisValues : garde les valeurs des axes toujours proposés', ({ assert }) => {
    assert.deepEqual(
      withoutDroppedAxisValues([21, 12], [COLOR, SIZE_AXIS], [SIZE_AXIS, COLOR]),
      [21, 12]
    )
  })

  test('withoutDroppedAxisValues : garde une valeur qu’aucun jeu n’affichait', ({ assert }) => {
    assert.deepEqual(withoutDroppedAxisValues([21, 99], [COLOR], []), [99])
    assert.deepEqual(withoutDroppedAxisValues([12], [COLOR], [COLOR]), [12])
  })
})
