import { test } from '@japa/runner'
import { resolveTranslationEnabled } from '#shared/helpers/translation_activation'

test.group('Activation de la traduction automatique', () => {
  test('sans réglage : active partout sauf en test (CI)', ({ assert }) => {
    assert.isTrue(resolveTranslationEnabled(undefined, 'production'))
    assert.isTrue(resolveTranslationEnabled(undefined, 'development'))
    assert.isFalse(resolveTranslationEnabled(undefined, 'test'))
  })

  test('un réglage explicite l’emporte, dans les deux sens', ({ assert }) => {
    assert.isFalse(resolveTranslationEnabled(false, 'production'))
    assert.isTrue(resolveTranslationEnabled(true, 'test'))
  })
})
