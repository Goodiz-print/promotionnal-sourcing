import { test } from '@japa/runner'
import {
  defaultTechniqueId,
  hasSeveralDefaultTechniques,
  markingImageObjectIds,
  positionImage,
} from '#shared/helpers/marking'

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

  test('positionImage : la photo fournie fait foi, sinon celle de la position de même nom', ({
    assert,
  }) => {
    const known = { imageStorageObjectId: 4, imageSourceUrl: 'https://supplier.example/a.jpg' }

    // Formulaire : aucune photo fournie, la photo connue est gardée.
    assert.deepEqual(positionImage({ name: 'Face' }, known), known)
    assert.deepEqual(positionImage({ name: 'Face' }, undefined), {
      imageStorageObjectId: null,
      imageSourceUrl: null,
    })
    // Import : photo remplacée, ou retirée.
    assert.deepEqual(
      positionImage({ name: 'Face', imageStorageObjectId: 9, imageSourceUrl: 'b' }, known),
      { imageStorageObjectId: 9, imageSourceUrl: 'b' }
    )
    assert.deepEqual(positionImage({ name: 'Face', imageStorageObjectId: null }, known), {
      imageStorageObjectId: null,
      imageSourceUrl: null,
    })
  })

  test('markingImageObjectIds : objets distincts, sans zone sans photo', ({ assert }) => {
    const ids = markingImageObjectIds([
      { imageStorageObjectId: 4, imageSourceUrl: 'a' },
      { imageStorageObjectId: null, imageSourceUrl: null },
      { imageStorageObjectId: 4, imageSourceUrl: 'a' },
      { imageStorageObjectId: 6, imageSourceUrl: null },
    ])
    assert.deepEqual(ids, [4, 6])
  })
})
