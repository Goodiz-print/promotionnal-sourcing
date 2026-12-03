import { test } from '@japa/runner'
import { distinctValues, localizedLists } from '#shared/helpers/search_document'

test.group('Document de recherche — helpers', () => {
  test('distinctValues retire vides, espaces et doublons en gardant l’ordre', ({ assert }) => {
    assert.deepEqual(distinctValues(['SKU-2', ' SKU-1 ', null, '', undefined, 'SKU-2', '  ']), [
      'SKU-2',
      'SKU-1',
    ])
  })

  test('localizedLists réunit les valeurs d’une même langue', ({ assert }) => {
    assert.deepEqual(
      localizedLists([
        { locale: 'fr', values: ['gravure laser'] },
        { locale: 'en', values: ['laser engraving'] },
        { locale: 'fr', values: ['broderie', 'gravure laser'] },
      ]),
      { fr: ['gravure laser', 'broderie'], en: ['laser engraving'] }
    )
  })

  test('localizedLists omet une langue sans valeur', ({ assert }) => {
    assert.deepEqual(
      localizedLists([
        { locale: 'fr', values: [] },
        { locale: 'de', values: ['', '  '] },
      ]),
      {}
    )
  })
})
