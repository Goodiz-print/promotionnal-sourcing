import { test } from '@japa/runner'
import { imageIdsMissingVariants } from '#shared/helpers/image_variant'

const ALL = ['card', 'detail', 'zoom'] as const

test.group('imageIdsMissingVariants', () => {
  test('image sans variante : à générer', ({ assert }) => {
    assert.deepEqual(imageIdsMissingVariants([{ id: 1, storageObjectId: 10 }], []), [1])
  })

  test('image complète : ignorée ; image partielle : à générer', ({ assert }) => {
    const variants = [
      ...ALL.map((name) => ({ productImageId: 1, name })),
      { productImageId: 2, name: 'card' as const },
    ]
    assert.deepEqual(
      imageIdsMissingVariants(
        [
          { id: 1, storageObjectId: 10 },
          { id: 2, storageObjectId: 20 },
        ],
        variants
      ),
      [2]
    )
  })

  test('image non stockée : ignorée', ({ assert }) => {
    assert.deepEqual(imageIdsMissingVariants([{ id: 3, storageObjectId: null }], []), [])
  })

  test('aucune image : liste vide', ({ assert }) => {
    assert.deepEqual(imageIdsMissingVariants([], []), [])
  })
})
