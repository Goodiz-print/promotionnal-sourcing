import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import StorageObject from '#models/storage_object'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import SupplierMarkingImageService from '#services/supplier_feed/supplier_marking_image_service'
import { CategoryFactory } from '#database/factories/category_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { ProductMarkingPositionFactory } from '#database/factories/product_marking_position_factory'
import { StorageObjectFactory } from '#database/factories/storage_object_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { blankMarkingPositionExtras } from '#shared/helpers/supplier_feed'
import { useDatabase } from '#tests/utils/setup'
import { useFakeStorage } from '#tests/utils/storage'
import { FakeSupplierHttpClient } from '#tests/utils/supplier_feed'
import type { NormalizedMarkingPosition } from '#shared/types/supplier_feed'

const AREA_URL = 'https://assets.fixture.example/zones/face-area.jpg'
const PLAIN_URL = 'https://assets.fixture.example/zones/face.jpg'
const BACK_URL = 'https://assets.fixture.example/zones/back.png'
const JPEG = { content: Buffer.from('zone-face-jpeg'), mimeType: 'image/jpeg' }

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

/** Service branché sur un faux client HTTP servant `files`. */
async function serviceWith(files: FakeSupplierHttpClient['files'] = {}) {
  const http = new FakeSupplierHttpClient({}, files)
  app.container.swap(SupplierHttpClient, () => http)
  const service = await app.container.make(SupplierMarkingImageService)
  return { service, http }
}

test.group('SupplierMarkingImageService — photos des zones', (group) => {
  useDatabase(group)
  const storage = useFakeStorage(group)
  group.each.setup(() => () => app.container.restore(SupplierHttpClient))

  test('resolve : copie une fois la photo où la zone est dessinée', async ({ assert }) => {
    const { service, http } = await serviceWith({ [AREA_URL]: JPEG, [PLAIN_URL]: JPEG })

    const resolved = await service.resolve([
      zone({ imageWithAreaUrl: AREA_URL, imageWithoutAreaUrl: PLAIN_URL }),
      zone({ name: 'Dos', imageWithAreaUrl: AREA_URL }),
    ])

    assert.deepEqual(http.downloads, [AREA_URL])
    const objectId = resolved.byUrl.get(AREA_URL)!
    assert.deepEqual(resolved.freshStorageObjectIds, [objectId])
    const object = await StorageObject.findOrFail(objectId)
    assert.include(object.serialize(), { mimeType: 'image/jpeg', status: 'ready' })
    assert.match(object.key, /\.jpg$/)
  })

  test('resolve : sans photo dessinée, la photo simple est retenue', async ({ assert }) => {
    const { service, http } = await serviceWith({ [PLAIN_URL]: JPEG })

    const resolved = await service.resolve([zone({ imageWithoutAreaUrl: PLAIN_URL })])

    assert.deepEqual(http.downloads, [PLAIN_URL])
    assert.isTrue(resolved.byUrl.has(PLAIN_URL))
  })

  test('resolve : une photo déjà copiée pour une autre fiche n’est pas retéléchargée', async ({
    assert,
  }) => {
    const supplier = await SupplierFactory.create()
    const category = await CategoryFactory.create()
    const other = await ProductFactory.merge({
      supplierId: supplier.id,
      categoryId: category.id,
    }).create()
    const object = await StorageObjectFactory.create()
    await ProductMarkingPositionFactory.merge({
      productId: other.id,
      imageSourceUrl: AREA_URL,
      imageStorageObjectId: object.id,
    }).create()
    const { service, http } = await serviceWith()

    const resolved = await service.resolve([zone({ imageWithAreaUrl: AREA_URL })])

    assert.deepEqual(http.downloads, [])
    assert.equal(resolved.byUrl.get(AREA_URL), object.id)
    assert.deepEqual(resolved.freshStorageObjectIds, [])
  })

  test('resolve : photo injoignable ou qui n’est pas une image écartée', async ({ assert }) => {
    const html = 'https://assets.fixture.example/zones/page.jpg'
    const { service } = await serviceWith({
      [html]: { content: Buffer.from('<html></html>'), mimeType: 'text/html' },
      [BACK_URL]: { content: Buffer.from('zone-back-png'), mimeType: 'image/png; charset=binary' },
    })

    const resolved = await service.resolve([
      zone({ imageWithAreaUrl: html }),
      zone({ name: 'Manche', imageWithAreaUrl: 'https://assets.fixture.example/zones/down.jpg' }),
      zone({ name: 'Dos', imageWithAreaUrl: BACK_URL }),
    ])

    assert.deepEqual([...resolved.byUrl.keys()], [BACK_URL])
    const object = await StorageObject.findOrFail(resolved.byUrl.get(BACK_URL))
    assert.equal(object.mimeType, 'image/png')
  })

  test('resolve : photo servie en octet-stream reconnue à son contenu', async ({ assert }) => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01])
    const { service } = await serviceWith({
      [BACK_URL]: { content: png, mimeType: 'application/octet-stream' },
    })

    const resolved = await service.resolve([zone({ imageWithAreaUrl: BACK_URL })])

    const object = await StorageObject.findOrFail(resolved.byUrl.get(BACK_URL))
    assert.equal(object.mimeType, 'image/png')
    assert.match(object.key, /\.png$/)
  })

  test('resolve : un échec de stockage libère les copies déjà faites et remonte', async ({
    assert,
  }) => {
    const { service } = await serviceWith({
      [AREA_URL]: JPEG,
      [BACK_URL]: { content: Buffer.from('zone-back-png'), mimeType: 'image/png' },
    })
    // Le second envoi vers Cellar échoue, après une première copie réussie.
    const driver = storage.driver
    const put = driver.put.bind(driver)
    driver.put = async (key, content, mimeType) => {
      if (driver.puts.length === 1) throw new Error('Cellar indisponible')
      return put(key, content, mimeType)
    }

    await assert.rejects(() =>
      service.resolve([
        zone({ imageWithAreaUrl: AREA_URL }),
        zone({ name: 'Dos', imageWithAreaUrl: BACK_URL }),
      ])
    )

    assert.lengthOf(await StorageObject.query().where('status', 'ready'), 0)
  })
})
