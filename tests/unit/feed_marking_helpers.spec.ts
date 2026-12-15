import { test } from '@japa/runner'
import {
  markingImageInput,
  markingImageUrl,
  markingImageUrls,
  markingPositionMedia,
  markingTemplateDocuments,
} from '#shared/helpers/feed_marking'
import { blankMarkingPositionExtras } from '#shared/helpers/supplier_feed'
import type { NormalizedMarkingPosition, ResolvedMarkingImages } from '#shared/types/supplier_feed'

const AREA = 'https://supplier.example/zones/face-area.jpg'
const PLAIN = 'https://supplier.example/zones/face.jpg'
const TEMPLATE = 'https://supplier.example/zones/face.pdf'

function zone(overrides: Partial<NormalizedMarkingPosition> = {}): NormalizedMarkingPosition {
  return {
    ...blankMarkingPositionExtras(),
    name: 'Face',
    maxWidthMm: null,
    maxHeightMm: null,
    techniques: [],
    ...overrides,
  }
}

function copied(byUrl: Record<string, number>): ResolvedMarkingImages {
  return { byUrl: new Map(Object.entries(byUrl)), freshStorageObjectIds: [] }
}

test.group('feed marking helpers (lot 4c)', () => {
  test('markingImageUrl : zone dessinée d’abord, sinon photo simple, sinon null', ({ assert }) => {
    assert.equal(
      markingImageUrl(zone({ imageWithAreaUrl: AREA, imageWithoutAreaUrl: PLAIN })),
      AREA
    )
    assert.equal(markingImageUrl(zone({ imageWithoutAreaUrl: PLAIN })), PLAIN)
    assert.isNull(markingImageUrl(zone()))
  })

  test('markingImageUrls : photos distinctes, sans zone vide', ({ assert }) => {
    const urls = markingImageUrls([
      zone({ imageWithAreaUrl: AREA }),
      zone({ name: 'Dos' }),
      zone({ name: 'Manche', imageWithAreaUrl: AREA, imageWithoutAreaUrl: PLAIN }),
      zone({ name: 'Côté', imageWithoutAreaUrl: PLAIN }),
    ])
    assert.deepEqual(urls, [AREA, PLAIN])
  })

  test('markingTemplateDocuments : un document `marking_template` par gabarit annoncé', ({
    assert,
  }) => {
    assert.deepEqual(markingTemplateDocuments([zone({ templateUrl: TEMPLATE }), zone()]), [
      { url: TEMPLATE, type: 'marking_template', name: null },
    ])
  })

  test('markingImageInput : rien (photo gardée), null (retirée) ou la copie', ({ assert }) => {
    // Photos laissées telles quelles (`--skip-images`) ou copie en échec : rien.
    assert.deepEqual(markingImageInput(AREA, null), {})
    assert.deepEqual(markingImageInput(AREA, copied({})), {})
    // Le flux n'annonce plus de photo : retirée.
    assert.deepEqual(markingImageInput(null, copied({})), {
      imageStorageObjectId: null,
      imageSourceUrl: null,
    })
    assert.deepEqual(markingImageInput(AREA, copied({ [AREA]: 7 })), {
      imageStorageObjectId: 7,
      imageSourceUrl: AREA,
    })
  })

  test('markingPositionMedia : gabarit rattaché par URL, null s’il ne l’est pas', ({ assert }) => {
    const media = { templateIds: new Map([[TEMPLATE, 14]]), images: copied({ [AREA]: 7 }) }

    assert.deepEqual(
      markingPositionMedia(zone({ imageWithAreaUrl: AREA, templateUrl: TEMPLATE }), media),
      { templateDocumentId: 14, imageStorageObjectId: 7, imageSourceUrl: AREA }
    )
    assert.deepEqual(
      markingPositionMedia(zone({ templateUrl: 'https://supplier.example/other.pdf' }), {
        ...media,
        images: null,
      }),
      { templateDocumentId: null }
    )
  })
})
