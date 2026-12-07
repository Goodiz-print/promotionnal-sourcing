import { test } from '@japa/runner'
import { filledFields, sourceTextChanged } from '#shared/helpers/translation_fields'

test.group('translation fields', () => {
  test('filledFields ne garde que les champs texte renseignés', ({ assert }) => {
    const source = { name: 'Stylo', description: '   ', keywords: ['a'], other: 'x', id: 4 }

    assert.deepEqual(filledFields(source, ['name', 'description', 'keywords', 'missing']), {
      name: 'Stylo',
    })
  })

  test('sourceTextChanged : vrai pour une fiche nouvelle ou un texte modifié', ({ assert }) => {
    const text = { name: 'Stylo', description: 'Encre bleue', keywords: ['stylo'] }

    assert.isTrue(sourceTextChanged(null, text))
    assert.isTrue(sourceTextChanged(text, { ...text, name: 'Stylo bille' }))
    assert.isTrue(sourceTextChanged(text, { ...text, description: null }))
    assert.isTrue(sourceTextChanged(text, { ...text, keywords: ['stylo', 'bille'] }))
  })

  test('sourceTextChanged : faux quand rien ne change, mots-clés absents ou vides compris', ({
    assert,
  }) => {
    const text = { name: 'Stylo', description: 'Encre bleue', keywords: null }

    assert.isFalse(sourceTextChanged(text, { ...text }))
    assert.isFalse(sourceTextChanged(text, { ...text, keywords: [] }))
  })
})
