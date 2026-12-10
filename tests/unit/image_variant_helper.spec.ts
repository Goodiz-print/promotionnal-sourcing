import { test } from '@japa/runner'
import {
  findVariantUrl,
  imageIdsMissingVariants,
  imageVariantUrl,
  productCardImageUrl,
} from '#shared/helpers/image_variant'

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

const VARIANTS = [
  { name: 'card' as const, url: 'https://cdn/card.webp' },
  { name: 'detail' as const, url: 'https://cdn/detail.webp' },
]

test.group('findVariantUrl', () => {
  test('variante présente : son URL', ({ assert }) => {
    assert.equal(findVariantUrl(VARIANTS, 'detail'), 'https://cdn/detail.webp')
  })

  test('variante absente : null', ({ assert }) => {
    assert.isNull(findVariantUrl(VARIANTS, 'zoom'))
    assert.isNull(findVariantUrl([], 'card'))
  })
})

test.group('imageVariantUrl', () => {
  test('variante générée : son URL', ({ assert }) => {
    assert.equal(
      imageVariantUrl({ url: 'https://cdn/original.jpg', variants: VARIANTS }, 'card'),
      'https://cdn/card.webp'
    )
  })

  test('variante manquante : repli sur l’original', ({ assert }) => {
    assert.equal(
      imageVariantUrl({ url: 'https://cdn/original.jpg', variants: VARIANTS }, 'zoom'),
      'https://cdn/original.jpg'
    )
  })
})

test.group('productCardImageUrl', () => {
  test('variante card connue : elle est choisie', ({ assert }) => {
    assert.equal(
      productCardImageUrl({
        imageUrl: 'https://cdn/original.jpg',
        cardImageUrl: 'https://cdn/card.webp',
      }),
      'https://cdn/card.webp'
    )
  })

  test('variante pas encore générée : repli sur l’original', ({ assert }) => {
    assert.equal(
      productCardImageUrl({ imageUrl: 'https://cdn/original.jpg', cardImageUrl: null }),
      'https://cdn/original.jpg'
    )
  })

  test('sans image principale : null, même avec une variante orpheline', ({ assert }) => {
    assert.isNull(productCardImageUrl({ imageUrl: null, cardImageUrl: null }))
    assert.isNull(productCardImageUrl({ imageUrl: null, cardImageUrl: 'https://cdn/card.webp' }))
  })
})
