import { test } from '@japa/runner'
import { matchesToast } from '#tests/browser/utils/toasts'

test.group('Toasts enregistrés (e2e)', () => {
  test('matchesToast trouve une sous-chaîne', ({ assert }) => {
    assert.isTrue(matchesToast(['Campagne lancée', 'Autre'], 'lancée'))
  })

  test('matchesToast accepte une expression régulière', ({ assert }) => {
    assert.isTrue(matchesToast(['Profil mis à jour.'], /mis à jour/))
  })

  test('matchesToast est faux sans toast correspondant', ({ assert }) => {
    assert.isFalse(matchesToast([], 'lancée'))
    assert.isFalse(matchesToast(['Contact ajouté.'], 'supprimé'))
  })
})
