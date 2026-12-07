import { test } from '@japa/runner'
import { distinctValues, embeddingNames, localizedLists } from '#shared/helpers/search_document'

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

test.group('search document — embeddingNames', () => {
  test('place le nom source en tête, puis les langues du site dans leur ordre', ({ assert }) => {
    const names = [
      { locale: 'en', name: 'Black folding umbrella' },
      { locale: 'it', name: 'Ombrello pieghevole nero' },
      { locale: 'fr', name: 'Parapluie pliant noir' },
    ]

    assert.deepEqual(embeddingNames(names, 'it'), [
      'Ombrello pieghevole nero',
      'Parapluie pliant noir',
      'Black folding umbrella',
    ])
  })

  test('écarte les langues hors du site, les noms vides et les doublons', ({ assert }) => {
    const names = [
      { locale: 'fr', name: 'Mug' },
      { locale: 'en', name: 'Mug' },
      { locale: 'de', name: '  ' },
      { locale: 'es', name: null },
      { locale: 'ja', name: 'マグカップ' },
    ]

    assert.deepEqual(embeddingNames(names, 'fr'), ['Mug'])
  })

  test('sans ligne dans la langue source, garde les langues du site disponibles', ({ assert }) => {
    assert.deepEqual(embeddingNames([{ locale: 'en', name: 'Pen' }], 'fr'), ['Pen'])
    assert.deepEqual(embeddingNames([], 'fr'), [])
  })
})
