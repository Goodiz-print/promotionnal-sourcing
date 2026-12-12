import { test } from '@japa/runner'
import {
  isListAttribute,
  isListSettingAllowed,
  requiresListAttribute,
} from '#shared/helpers/attribute_settings'
import { ATTRIBUTE_DATA_TYPES } from '#shared/types/attribute'

const NON_LIST_TYPES = ['number', 'string', 'boolean'] as const

test.group('isListAttribute', () => {
  test('seul le type enum est une liste de valeurs', ({ assert }) => {
    assert.deepEqual(
      ATTRIBUTE_DATA_TYPES.filter((type) => isListAttribute(type)),
      ['enum']
    )
  })

  test('une valeur absente ou inconnue n’est pas une liste', ({ assert }) => {
    assert.isFalse(isListAttribute(undefined))
    assert.isFalse(isListAttribute(null))
    assert.isFalse(isListAttribute('list'))
  })
})

test.group('requiresListAttribute', () => {
  test('« liste multiple » cochée et le mode ET exigent une liste', ({ assert }) => {
    assert.isTrue(requiresListAttribute(true))
    assert.isTrue(requiresListAttribute('all'))
  })

  test('les valeurs neutres n’exigent rien', ({ assert }) => {
    assert.isFalse(requiresListAttribute(false))
    assert.isFalse(requiresListAttribute('any'))
    assert.isFalse(requiresListAttribute(undefined))
  })
})

test.group('isListSettingAllowed', () => {
  test('une liste accepte tous les réglages', ({ assert }) => {
    assert.isTrue(isListSettingAllowed('enum', true))
    assert.isTrue(isListSettingAllowed('enum', 'all'))
    assert.isTrue(isListSettingAllowed('enum', false))
    assert.isTrue(isListSettingAllowed('enum', 'any'))
  })

  NON_LIST_TYPES.forEach((type) => {
    test(`un attribut ${type} refuse « liste multiple » et le mode ET`, ({ assert }) => {
      assert.isFalse(isListSettingAllowed(type, true))
      assert.isFalse(isListSettingAllowed(type, 'all'))
    })

    test(`un attribut ${type} accepte les valeurs neutres`, ({ assert }) => {
      assert.isTrue(isListSettingAllowed(type, false))
      assert.isTrue(isListSettingAllowed(type, 'any'))
    })
  })

  test('sans type connu, un réglage de liste est refusé', ({ assert }) => {
    assert.isFalse(isListSettingAllowed(undefined, true))
    assert.isTrue(isListSettingAllowed(undefined, false))
  })
})
