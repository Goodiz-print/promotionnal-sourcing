import { test } from '@japa/runner'
import { defaultTechniqueId, hasSeveralDefaultTechniques } from '#shared/helpers/marking'

test.group('marking helpers', () => {
  test('defaultTechniqueId : sans indicateur, la technique connue est conservée', ({ assert }) => {
    const techniques = [{ markingTechniqueId: 1 }, { markingTechniqueId: 2, maxColors: 3 }]
    assert.equal(defaultTechniqueId(techniques, 2), 2)
    assert.isNull(defaultTechniqueId(techniques, null))
    assert.equal(defaultTechniqueId([], 7), 7)
  })

  test('defaultTechniqueId : un indicateur fourni fait foi', ({ assert }) => {
    const explicit = [
      { markingTechniqueId: 1, isDefault: false },
      { markingTechniqueId: 2, isDefault: true },
    ]
    assert.equal(defaultTechniqueId(explicit, 1), 2)
    // Aucune à `true` : le défaut connu est retiré.
    assert.isNull(defaultTechniqueId([{ markingTechniqueId: 1, isDefault: false }], 1))
    // Indicateur partiel : les techniques sans indicateur valent `false`.
    assert.isNull(
      defaultTechniqueId(
        [{ markingTechniqueId: 1 }, { markingTechniqueId: 2, isDefault: false }],
        1
      )
    )
  })

  test('hasSeveralDefaultTechniques : au plus une technique par défaut', ({ assert }) => {
    const one = { markingTechniqueId: 1, isDefault: true }
    assert.isFalse(hasSeveralDefaultTechniques([]))
    assert.isFalse(hasSeveralDefaultTechniques([one, { markingTechniqueId: 2 }]))
    assert.isTrue(hasSeveralDefaultTechniques([one, { markingTechniqueId: 2, isDefault: true }]))
  })
})
