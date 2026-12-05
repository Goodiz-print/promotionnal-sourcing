import { test } from '@japa/runner'
import { formatScoredResults, scoresById, skippedResult } from '#shared/helpers/search_evaluation'

test.group('Helpers — évaluation de la recherche', () => {
  test('scoresById associe chaque identifiant à son score', ({ assert }) => {
    assert.deepEqual(scoresById({ ids: [7, 3], total: 2, scores: [0.9, 0.42] }), {
      7: 0.9,
      3: 0.42,
    })
  })

  test('scoresById est vide quand le moteur ne donne pas de score', ({ assert }) => {
    assert.deepEqual(scoresById({ ids: [7, 3], total: 2 }), {})
    assert.deepEqual(scoresById({ ids: [7, 3], total: 2, scores: [0.9] }), { 7: 0.9 })
  })

  test('formatScoredResults accole le score à chaque fiche, dans l’ordre', ({ assert }) => {
    assert.equal(
      formatScoredResults({ returned: ['a', 'b'], scores: [0.934, 0.7] }),
      'a (0.93), b (0.70)'
    )
  })

  test('formatScoredResults laisse la fiche seule sans score connu', ({ assert }) => {
    assert.equal(formatScoredResults({ returned: ['a', 'b'], scores: [null, 0.5] }), 'a, b (0.50)')
    assert.equal(formatScoredResults({ returned: ['a'] }), 'a')
    assert.equal(formatScoredResults({ returned: [] }), '')
  })

  test('skippedResult : requête ignorée, sans résultat ni latence', ({ assert }) => {
    assert.deepEqual(skippedResult({ id: 'img-texte', kind: 'image', query: 'stylo' }), {
      id: 'img-texte',
      kind: 'image',
      query: 'stylo',
      status: 'skipped',
      recallAt10: 0,
      returned: [],
      missing: [],
      unexpected: [],
      latencyMs: 0,
    })
  })
})
