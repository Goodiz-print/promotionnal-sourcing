import { test } from '@japa/runner'
import { feedCertificationChanges } from '#shared/helpers/certification'

test.group('Certifications — alignement sur le flux', () => {
  test('ajoute ce que le flux annonce, sans doublon', ({ assert }) => {
    assert.deepEqual(feedCertificationChanges([], [3, 5, 3]), { attach: [3, 5], detach: [] })
  })

  test('retire seulement les lignes du flux qu’il n’annonce plus', ({ assert }) => {
    const current = [
      { certificationId: 1, source: 'feed' as const },
      { certificationId: 2, source: 'manual' as const },
      { certificationId: 3, source: 'feed' as const },
    ]
    assert.deepEqual(feedCertificationChanges(current, [3]), { attach: [], detach: [1] })
  })

  test('un label saisi à la main et annoncé par le flux reste tel quel', ({ assert }) => {
    const current = [{ certificationId: 2, source: 'manual' as const }]
    assert.deepEqual(feedCertificationChanges(current, [2]), { attach: [], detach: [] })
  })

  test('flux sans label : retire toutes les lignes du flux, garde les saisies', ({ assert }) => {
    const current = [
      { certificationId: 1, source: 'feed' as const },
      { certificationId: 2, source: 'manual' as const },
    ]
    assert.deepEqual(feedCertificationChanges(current, []), { attach: [], detach: [1] })
  })
})
