import { test } from '@japa/runner'
import { filledFields, pickFields } from '#shared/helpers/translation_fields'

test.group('translation fields', () => {
  test('filledFields ne garde que les champs texte renseignés', ({ assert }) => {
    const source = { name: 'Stylo', description: '   ', keywords: ['a'], other: 'x', id: 4 }

    assert.deepEqual(filledFields(source, ['name', 'description', 'keywords', 'missing']), {
      name: 'Stylo',
    })
  })

  test('pickFields restreint aux champs demandés', ({ assert }) => {
    const fields = { name: 'Stylo', description: 'Encre bleue' }

    assert.deepEqual(pickFields(fields, ['name']), { name: 'Stylo' })
    assert.deepEqual(pickFields(fields, ['label']), {})
  })

  test('pickFields rend tous les champs sans restriction', ({ assert }) => {
    const fields = { name: 'Stylo', description: 'Encre bleue' }

    assert.deepEqual(pickFields(fields, undefined), fields)
  })
})
