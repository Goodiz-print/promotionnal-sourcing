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
  test('plage d’âges ou âge avec unité, de 16 ans au plus', ({ assert }) => {
    ;['5-6', '4/6', '11-12', '13 - 14', '12 ans', '4 years', '8Y', '16 yrs'].forEach((size) =>
      assert.isTrue(isChildAgeSize(size), size)
    )
  })

  test('nombre seul (taille femme UK/US, pointure) : non', ({ assert }) => {
    ;['8', '12', '16', '36'].forEach((size) => assert.isFalse(isChildAgeSize(size), size))
  })

  test('pointure, âge nul ou libellé non numérique : non', ({ assert }) => {
    ;['40-41', '037', '0 ans', '14-18', '18 ans', 'M', 'MUJ', ''].forEach((size) =>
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

  test('taille multiple au tiret ou à la virgule : chaque valeur', ({ assert }) => {
    assert.deepEqual(SIZES.match('S-M'), [3, 4])
    assert.deepEqual(SIZES.match('XS - XL'), [2, 6])
    assert.deepEqual(SIZES.match('S, M'), [3, 4])
    assert.deepEqual(SIZES.match('S, M/L'), [3, 4, 5])
  })

  test('synonyme contenant un tiret : reconnu tel quel, sans découpe', ({ assert }) => {
    const oneSize = new SizeMatcher([{ id: 20, slug: 'tu', labels: ['one-size'] }])
    assert.deepEqual(oneSize.match('One-size'), [20])
    assert.deepEqual(oneSize.unmatchedParts('One-size'), [])
  })

  test('âge d’enfant → « Tailles enfant », sans doublon', ({ assert }) => {
    assert.deepEqual(SIZES.match('5-6'), [10])
    assert.deepEqual(SIZES.match('8 ans'), [10])
    assert.deepEqual(SIZES.match('4/6'), [10])
    assert.deepEqual(SIZES.match('5-6/7-8'), [10])
  })

  test('nombre seul (« 12 », taille femme UK/US) : aucune valeur', ({ assert }) => {
    assert.deepEqual(SIZES.match('8'), [])
    assert.deepEqual(SIZES.match('12'), [])
    assert.deepEqual(SIZES.match('14'), [])
  })

  test('pointure, genre ou vide : aucune valeur', ({ assert }) => {
    assert.deepEqual(SIZES.match('38'), [])
    assert.deepEqual(SIZES.match('   '), [])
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

test.group('Tailles — parties non reconnues', () => {
  test('libellé entièrement reconnu : aucune partie', ({ assert }) => {
    assert.deepEqual(SIZES.unmatchedParts('M/L'), [])
    assert.deepEqual(SIZES.unmatchedParts('S-M'), [])
    assert.deepEqual(SIZES.unmatchedParts('5-6'), [])
    assert.deepEqual(SIZES.unmatchedParts(null), [])
  })

  test('partie tronquée ou inconnue : listée, dans l’ordre', ({ assert }) => {
    assert.deepEqual(SIZES.unmatchedParts('XL/XX'), ['XX'])
    assert.deepEqual(SIZES.unmatchedParts('M/40'), ['40'])
    assert.deepEqual(SIZES.unmatchedParts('40-41'), ['40', '41'])
    assert.deepEqual(SIZES.unmatchedParts('MUJ'), ['MUJ'])
  })

  test('âge sans valeur « kids » au référentiel : non reconnu', ({ assert }) => {
    const adults = new SizeMatcher([{ id: 3, slug: 's', labels: [] }])
    assert.deepEqual(adults.unmatchedParts('5-6'), ['5-6'])
  })
})
