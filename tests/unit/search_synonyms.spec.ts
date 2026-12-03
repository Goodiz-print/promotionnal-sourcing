import { test } from '@japa/runner'
import { buildSynonymMap } from '#shared/helpers/search_synonyms'

test.group('Synonymes de recherche — buildSynonymMap', () => {
  test('chaque terme d’un groupe pointe vers tous les autres', ({ assert }) => {
    assert.deepEqual(buildSynonymMap([['Gourde', 'bouteille isotherme', 'Bottle']]), {
      'bottle': ['bouteille isotherme', 'gourde'],
      'bouteille isotherme': ['bottle', 'gourde'],
      'gourde': ['bottle', 'bouteille isotherme'],
    })
  })

  test('les termes sont normalisés et dédoublonnés', ({ assert }) => {
    assert.deepEqual(buildSynonymMap([['  Stylo  bille ', 'stylo bille', 'BIC', '']]), {
      'bic': ['stylo bille'],
      'stylo bille': ['bic'],
    })
  })

  test('un groupe d’un seul terme est ignoré', ({ assert }) => {
    assert.deepEqual(buildSynonymMap([['mug'], [], ['Mug', 'mug ']]), {})
  })

  test('un terme commun cumule ses équivalents sans fusionner les groupes', ({ assert }) => {
    const map = buildSynonymMap([
      ['bleu', 'marine'],
      ['bleu', 'azur'],
    ])

    assert.deepEqual(map.bleu, ['azur', 'marine'])
    assert.deepEqual(map.marine, ['bleu'])
    assert.deepEqual(map.azur, ['bleu'])
  })

  test('la sortie est stable quel que soit l’ordre d’entrée', ({ assert }) => {
    const a = buildSynonymMap([
      ['tote bag', 'sac'],
      ['mug', 'tasse'],
    ])
    const b = buildSynonymMap([
      ['tasse', 'mug'],
      ['sac', 'tote bag'],
    ])

    assert.equal(JSON.stringify(a), JSON.stringify(b))
  })
})
