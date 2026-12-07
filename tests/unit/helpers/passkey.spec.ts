import { test } from '@japa/runner'
import { isCancelledCeremony } from '#shared/helpers/passkey'

function namedError(name: string): Error {
  const error = new Error('webauthn')
  error.name = name
  return error
}

test.group('isCancelledCeremony', () => {
  test('reconnaît un refus de l’utilisateur', ({ assert }) => {
    assert.isTrue(isCancelledCeremony(namedError('NotAllowedError')))
  })

  test('reconnaît une cérémonie abandonnée', ({ assert }) => {
    assert.isTrue(isCancelledCeremony(namedError('AbortError')))
  })

  test('ne masque pas une vraie erreur', ({ assert }) => {
    assert.isFalse(isCancelledCeremony(namedError('SecurityError')))
    assert.isFalse(isCancelledCeremony(new Error('boom')))
  })

  test('ignore une valeur qui n’est pas une erreur', ({ assert }) => {
    assert.isFalse(isCancelledCeremony({ name: 'AbortError' }))
    assert.isFalse(isCancelledCeremony(null))
  })
})
