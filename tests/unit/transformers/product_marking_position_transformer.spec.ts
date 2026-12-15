import { test } from '@japa/runner'
import { StorageObjectFactory } from '#database/factories/storage_object_factory'
import ProductDocument from '#models/product_document'
import ProductMarkingPosition from '#models/product_marking_position'
import ProductMarkingPositionTechnique from '#models/product_marking_position_technique'
import MarkingTechnique from '#models/marking_technique'
import ProductMarkingPositionTransformer from '#transformers/product_marking_position_transformer'
import type StorageObject from '#models/storage_object'

const urlFor = (object: StorageObject) => `https://cellar.test/${object.key}`

/** Zone « Face » avec une technique, photo et gabarit préchargés au besoin. */
async function position({ withFiles }: { withFiles: boolean }) {
  const zone = new ProductMarkingPosition().merge({
    id: 5,
    productId: 9,
    name: 'Face',
    maxWidthMm: 60,
    maxHeightMm: null,
    templateDocumentId: withFiles ? 14 : null,
    imageStorageObjectId: withFiles ? 41 : null,
    imageSourceUrl: withFiles ? 'https://supplier.example/zones/face.jpg' : null,
    position: 0,
  })
  const technique = new MarkingTechnique().merge({ id: 3, slug: 'screen-printing' })
  technique.$setRelated('translations', [])
  const row = new ProductMarkingPositionTechnique().merge({
    id: 8,
    markingPositionId: 5,
    markingTechniqueId: 3,
    maxColors: 2,
    defaultSetupCharge: '35.00',
  })
  row.$setRelated('technique', technique)
  zone.$setRelated('techniques', [row])
  if (!withFiles) return zone

  const photo = await StorageObjectFactory.merge({ id: 41, key: 'zones/face.jpg' }).make()
  const pdf = await StorageObjectFactory.merge({ id: 42, key: 'zones/face.pdf' }).make()
  const template = new ProductDocument().merge({ id: 14, storageObjectId: 42 })
  template.$setRelated('storageObject', pdf)
  zone.$setRelated('image', photo)
  zone.$setRelated('templateDocument', template)
  return zone
}

test.group('ProductMarkingPositionTransformer', () => {
  test('forme exacte : photo et gabarit en URL Cellar, sans URL ni id d’objet fournisseur', async ({
    assert,
  }) => {
    const output = new ProductMarkingPositionTransformer(
      await position({ withFiles: true }),
      'fr',
      urlFor
    ).toObject()

    assert.deepEqual(output, {
      id: 5,
      name: 'Face',
      maxWidthMm: 60,
      maxHeightMm: null,
      templateDocumentId: 14,
      imageUrl: 'https://cellar.test/zones/face.jpg',
      templateUrl: 'https://cellar.test/zones/face.pdf',
      position: 0,
      techniques: [
        {
          id: 8,
          markingTechniqueId: 3,
          techniqueSlug: 'screen-printing',
          techniqueName: null,
          techniqueFamily: '',
          maxColors: 2,
          defaultSetupCharge: '35.00',
        },
      ],
    })
    assert.notProperty(output, 'imageSourceUrl')
    assert.notProperty(output, 'imageStorageObjectId')
  })

  test('sans `urlFor` ou sans fichier préchargé : photo et gabarit à null', async ({ assert }) => {
    const withFiles = await position({ withFiles: true })
    const bare = await position({ withFiles: false })

    const noResolver = new ProductMarkingPositionTransformer(withFiles, 'fr').toObject()
    const noFiles = new ProductMarkingPositionTransformer(bare, 'fr', urlFor).toObject()

    assert.include(noResolver, { imageUrl: null, templateUrl: null })
    assert.include(noFiles, { imageUrl: null, templateUrl: null })
  })
})
