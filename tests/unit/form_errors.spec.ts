import { test } from '@japa/runner'
import { arrayFieldError } from '#shared/helpers/form_errors'

test.group('arrayFieldError', () => {
  test('préfère l’erreur du champ lui-même', ({ assert }) => {
    assert.equal(
      arrayFieldError({ 'widgets.0.key': 'clé', 'widgets': 'liste' }, 'widgets'),
      'liste'
    )
  })

  test('à défaut, la première erreur d’un de ses éléments', ({ assert }) => {
    assert.equal(
      arrayFieldError({ 'widgets.1.visible': 'visible', 'widgets.2.key': 'clé' }, 'widgets'),
      'visible'
    )
  })

  test('ignore les autres champs, même de nom proche', ({ assert }) => {
    assert.isUndefined(arrayFieldError({ widgetsCount: 'x', other: 'y' }, 'widgets'))
    assert.isUndefined(arrayFieldError({}, 'widgets'))
  })
})
