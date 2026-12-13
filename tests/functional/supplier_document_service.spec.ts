import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import ProductDocument from '#models/product_document'
import StorageObject from '#models/storage_object'
import SupplierDocumentService from '#services/supplier_feed/supplier_document_service'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import { CategoryFactory } from '#database/factories/category_factory'
import { ProductDocumentFactory } from '#database/factories/product_document_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { StorageObjectFactory } from '#database/factories/storage_object_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { DOCUMENT_MAX_BYTES } from '#shared/types/document'
import { pdfBuffer, useFakeGhostscript } from '#tests/utils/pdf'
import { useDatabase } from '#tests/utils/setup'
import { useFakeStorage } from '#tests/utils/storage'
import { FakeSupplierHttpClient } from '#tests/utils/supplier_feed'
import type Product from '#models/product'
import type { NormalizedDocument, ResolvedFeedDocuments } from '#shared/types/supplier_feed'

const FSC_URL = 'https://assets.fixture.example/docs/fsc.pdf'
const REACH_URL = 'https://assets.fixture.example/docs/reach.pdf'
const PDF = { content: pdfBuffer(2_000), mimeType: 'application/pdf' }

async function product(): Promise<Product> {
  const supplier = await SupplierFactory.create()
  const category = await CategoryFactory.create()
  return ProductFactory.merge({ supplierId: supplier.id, categoryId: category.id }).create()
}

function certificate(url: string, name: string | null = 'Certificat FSC'): NormalizedDocument {
  return { url, type: 'certificate', name }
}

/** Service branché sur un faux client HTTP servant `files`. */
async function serviceWith(files: FakeSupplierHttpClient['files'] = {}) {
  const http = new FakeSupplierHttpClient({}, files)
  app.container.swap(SupplierHttpClient, () => http)
  const service = await app.container.make(SupplierDocumentService)
  return { service, http }
}

/** Résout puis écrit les documents d'une fiche, comme l'import. */
async function importDocuments(
  service: SupplierDocumentService,
  sheet: Product,
  feed: NormalizedDocument[]
): Promise<{ resolved: ResolvedFeedDocuments; tombstones: number[] }> {
  const resolved = await service.resolve(feed)
  const tombstones = await db.transaction((trx) => service.syncFromFeed(trx, sheet, resolved))
  return { resolved, tombstones }
}

function documentsOf(productId: number) {
  return ProductDocument.query().where('productId', productId).orderBy('id')
}

test.group('SupplierDocumentService — copie des PDF', (group) => {
  useDatabase(group)
  const storage = useFakeStorage(group)
  useFakeGhostscript(group)
  group.each.setup(() => () => app.container.restore(SupplierHttpClient))

  test('resolve : télécharge, compresse et stocke le PDF une fois', async ({ assert }) => {
    const { service, http } = await serviceWith({ [FSC_URL]: PDF })

    const resolved = await service.resolve([certificate(FSC_URL), certificate(FSC_URL, 'Doublon')])

    assert.deepEqual(http.downloads, [FSC_URL])
    assert.deepEqual(resolved.announcedUrls, [FSC_URL])
    const [document] = resolved.documents
    assert.deepInclude(document, {
      sourceUrl: FSC_URL,
      type: 'certificate',
      originalName: 'Certificat FSC',
      // `HalvingRunner` divise la taille : c'est la version compressée qui est stockée.
      sizeBytes: 1_000,
    })
    assert.deepEqual(resolved.freshStorageObjectIds, [document.storageObjectId])
    const object = await StorageObject.findOrFail(document.storageObjectId)
    assert.equal(object.mimeType, 'application/pdf')
  })

  test('resolve : une URL déjà copiée pour une autre fiche n’est pas retéléchargée', async ({
    assert,
  }) => {
    const object = await StorageObjectFactory.create()
    const other = await product()
    await ProductDocumentFactory.merge({
      productId: other.id,
      sourceUrl: FSC_URL,
      storageObjectId: object.id,
      sizeBytes: 4_321,
    }).create()
    const { service, http } = await serviceWith()

    const resolved = await service.resolve([certificate(FSC_URL)])

    assert.deepEqual(http.downloads, [])
    assert.deepInclude(resolved.documents[0], { storageObjectId: object.id, sizeBytes: 4_321 })
    assert.deepEqual(resolved.freshStorageObjectIds, [])
  })

  test('resolve : PDF trop lourd, illisible ou injoignable écarté, URL toujours annoncée', async ({
    assert,
  }) => {
    const heavy = 'https://assets.fixture.example/docs/heavy.pdf'
    const html = 'https://assets.fixture.example/docs/page.pdf'
    const { service } = await serviceWith({
      [heavy]: { content: pdfBuffer(DOCUMENT_MAX_BYTES + 1), mimeType: 'application/pdf' },
      [html]: { content: Buffer.from('<html></html>'), mimeType: 'text/html' },
      [REACH_URL]: PDF,
    })
    const unreachable = 'https://assets.fixture.example/docs/down.pdf'

    const resolved = await service.resolve(
      [heavy, html, unreachable, REACH_URL].map((url) => certificate(url))
    )

    assert.deepEqual(
      resolved.documents.map((document) => document.sourceUrl),
      [REACH_URL]
    )
    assert.deepEqual(resolved.announcedUrls, [heavy, html, unreachable, REACH_URL])
  })

  test('resolve : un échec de stockage libère les copies déjà faites et remonte', async ({
    assert,
  }) => {
    const { service } = await serviceWith({
      [FSC_URL]: PDF,
      [REACH_URL]: { content: pdfBuffer(3_000), mimeType: 'application/pdf' },
    })
    // Le second envoi vers Cellar échoue, après une première copie réussie.
    const driver = storage.driver
    const put = driver.put.bind(driver)
    driver.put = async (key, content, mimeType) => {
      if (driver.puts.length === 1) throw new Error('Cellar indisponible')
      return put(key, content, mimeType)
    }

    await assert.rejects(() => service.resolve([certificate(FSC_URL), certificate(REACH_URL)]))

    const ready = await StorageObject.query().where('status', 'ready')
    assert.lengthOf(ready, 0)
  })
})

test.group('SupplierDocumentService — rattachement à la fiche', (group) => {
  useDatabase(group)
  useFakeStorage(group)
  useFakeGhostscript(group)
  group.each.setup(() => () => app.container.restore(SupplierHttpClient))

  test('syncFromFeed : rattache, recale le nom, retire l’URL disparue et libère son fichier', async ({
    assert,
  }) => {
    const { service } = await serviceWith({ [FSC_URL]: PDF, [REACH_URL]: PDF })
    const sheet = await product()
    await importDocuments(service, sheet, [certificate(FSC_URL), certificate(REACH_URL, 'REACH')])
    const before = await documentsOf(sheet.id)
    const reach = before.find((document) => document.sourceUrl === REACH_URL)!

    const { tombstones } = await importDocuments(service, sheet, [
      { url: FSC_URL, type: 'safety', name: 'Certificat FSC v2' },
    ])

    const after = await documentsOf(sheet.id)
    assert.deepEqual(
      after.map((document) => [document.sourceUrl, document.type, document.originalName]),
      [[FSC_URL, 'safety', 'Certificat FSC v2']]
    )
    // Même contenu PDF : l'objet reste référencé par la ligne FSC, rien à purger.
    assert.equal(reach.storageObjectId, after[0].storageObjectId)
    assert.deepEqual(tombstones, [])
  })

  test('syncFromFeed : un fichier qui n’est plus référencé devient une pierre tombale', async ({
    assert,
  }) => {
    const { service } = await serviceWith({
      [FSC_URL]: PDF,
      [REACH_URL]: { content: pdfBuffer(3_000), mimeType: 'application/pdf' },
    })
    const sheet = await product()
    await importDocuments(service, sheet, [certificate(FSC_URL), certificate(REACH_URL)])

    const { tombstones } = await importDocuments(service, sheet, [certificate(FSC_URL)])

    assert.lengthOf(tombstones, 1)
    const tombstone = await StorageObject.findOrFail(tombstones[0])
    assert.equal(tombstone.status, 'pending_delete')
  })

  test('syncFromFeed : un document déposé à la main n’est jamais touché', async ({ assert }) => {
    const { service } = await serviceWith({ [FSC_URL]: PDF })
    const sheet = await product()
    const file = await StorageObjectFactory.create()
    const manual = await ProductDocumentFactory.merge({
      productId: sheet.id,
      originalName: 'Fiche maison.pdf',
      storageObjectId: file.id,
    }).create()

    await importDocuments(service, sheet, [certificate(FSC_URL)])
    await importDocuments(service, sheet, [])

    const remaining = await documentsOf(sheet.id)
    assert.deepEqual(
      remaining.map((document) => [document.id, document.sourceUrl]),
      [[manual.id, null]]
    )
  })

  test('syncFromFeed : une URL annoncée mais injoignable garde sa ligne', async ({ assert }) => {
    const { service } = await serviceWith({ [FSC_URL]: PDF })
    const sheet = await product()
    await importDocuments(service, sheet, [certificate(FSC_URL)])
    // Ligne gardée même si la copie Cellar était introuvable : l'URL est toujours annoncée.
    await ProductDocument.query().where('productId', sheet.id).update({ storageObjectId: null })
    const { service: offline } = await serviceWith()

    await importDocuments(offline, sheet, [certificate(FSC_URL)])

    assert.lengthOf(await documentsOf(sheet.id), 1)
  })

  test('templateIds : gabarits de la fiche par URL, jamais un document d’un autre type', async ({
    assert,
  }) => {
    const template = 'https://assets.fixture.example/docs/template.pdf'
    const { service } = await serviceWith({ [template]: PDF, [FSC_URL]: PDF })
    const [sheet, other] = [await product(), await product()]
    await importDocuments(service, sheet, [
      { url: template, type: 'marking_template', name: null },
      certificate(FSC_URL),
    ])
    await importDocuments(service, other, [{ url: template, type: 'marking_template', name: null }])

    const ids = await db.transaction((trx) =>
      service.templateIds(trx, sheet, [template, FSC_URL, REACH_URL])
    )

    const [row] = await ProductDocument.query()
      .where('productId', sheet.id)
      .where('sourceUrl', template)
    assert.deepEqual([...ids.entries()], [[template, row.id]])
    assert.equal(row.originalName, 'template.pdf')
  })

  test('syncFromFeed : un fichier partagé avec une autre fiche n’est pas libéré', async ({
    assert,
  }) => {
    const { service } = await serviceWith({ [FSC_URL]: PDF })
    const [first, second] = [await product(), await product()]
    await importDocuments(service, first, [certificate(FSC_URL)])
    await importDocuments(service, second, [certificate(FSC_URL)])

    const { tombstones } = await importDocuments(service, first, [])

    assert.deepEqual(tombstones, [])
    const [shared] = await documentsOf(second.id)
    const object = await StorageObject.findOrFail(shared.storageObjectId)
    assert.equal(object.status, 'ready')
  })
})
