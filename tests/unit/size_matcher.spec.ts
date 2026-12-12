import { test } from '@japa/runner'
import SizeMatcher, { isChildAgeSize, sizeKey } from '#shared/helpers/size_matcher'

/** Valeurs de l'attribut `size` du référentiel (`database/data/catalogue/spec/decisions.ts`). */
const SIZES = new SizeMatcher([
  { id: 1, slug: 'xxs', labels: ['XXS'] },
  { id: 2, slug: 'xs', labels: ['XS'] },
  { id: 3, slug: 's', labels: ['S'] },
  { id: 4, slug: 'm', labels: ['M'] },
  { id: 5, slug: 'l', labels: ['L'] },
  { id: 6, slug: 'xl', labels: ['XL'] },
  { id: 7, slug: '2xl', labels: ['2XL', 'XXL'] },
  { id: 8, slug: '3xl', labels: ['3XL'] },
  { id: 9, slug: '4xl', labels: ['4XL'] },
  { id: 10, slug: 'kids', labels: ['Tailles enfant'] },
])

test.group('Tailles — clé de comparaison', () => {
  test('sans casse ni espaces, X répétés écrits en chiffre', ({ assert }) => {
    assert.equal(sizeKey(' xl '), 'XL')
    assert.equal(sizeKey('XX L'), '2XL')
    assert.equal(sizeKey('XXXL'), '3XL')
    assert.equal(sizeKey('xxxxl'), '4XL')
    assert.equal(sizeKey('XXS'), 'XXS')
    assert.equal(sizeKey('Tailles enfant'), 'TAILLESENFANT')
  })
})

test.group('Tailles — âge d’enfant', () => {
  test('âge ou plage d’âges de 16 ans au plus', ({ assert }) => {
    ;['8', '16', '5-6', '11-12', '13 - 14', '12 ans', '4 years'].forEach((size) =>
      assert.isTrue(isChildAgeSize(size), size)
    )
  })

  test('pointure, âge nul ou libellé non numérique : non', ({ assert }) => {
    ;['36', '40-41', '037', '0', '14-18', 'M', 'MUJ', ''].forEach((size) =>
      assert.isFalse(isChildAgeSize(size), size)
    )
  })
})

test.group('Tailles — rapprochement', () => {
  test('égalité stricte : « S » ne reconnaît pas « XS », « XXL » est le 2XL', ({ assert }) => {
    assert.deepEqual(SIZES.match('S'), [3])
    assert.deepEqual(SIZES.match('xs'), [2])
    assert.deepEqual(SIZES.match('XXL'), [7])
    assert.deepEqual(SIZES.match('XXXL'), [8])
    assert.deepEqual(SIZES.match('4XL'), [9])
  })

  test('taille double : les deux valeurs, dans l’ordre', ({ assert }) => {
    assert.deepEqual(SIZES.match('M/L'), [4, 5])
    assert.deepEqual(SIZES.match('XL/XXL'), [6, 7])
    // Partie tronquée par le flux (« XL/XX ») : seule la partie reconnue compte.
    assert.deepEqual(SIZES.match('XL/XX'), [6])
  })

  test('âge d’enfant → « Tailles enfant », sans doublon', ({ assert }) => {
    assert.deepEqual(SIZES.match('5-6'), [10])
    assert.deepEqual(SIZES.match('8'), [10])
    assert.deepEqual(SIZES.match('4/6'), [10])
  })

  test('pointure, genre ou vide : aucune valeur', ({ assert }) => {
    assert.deepEqual(SIZES.match('38'), [])
    assert.deepEqual(SIZES.match('40-41'), [])
    assert.deepEqual(SIZES.match('MUJ'), [])
    assert.deepEqual(SIZES.match(''), [])
    assert.deepEqual(SIZES.match(null), [])
  })

  test('sans valeur « kids » au référentiel, un âge reste non reconnu', ({ assert }) => {
    const adults = new SizeMatcher([{ id: 3, slug: 's', labels: [] }])
    assert.deepEqual(adults.match('S'), [3])
    assert.deepEqual(adults.match('5-6'), [])
  })
})
