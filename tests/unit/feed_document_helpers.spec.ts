import { test } from '@japa/runner'
import {
  feedDocumentChanges,
  feedDocumentName,
  uniqueFeedDocuments,
  urlFileName,
} from '#shared/helpers/feed_document'
import type {
  FeedDocumentRow,
  NormalizedDocument,
  ResolvedFeedDocument,
} from '#shared/types/supplier_feed'

const URL_A = 'https://assets.fixture.example/docs/a.pdf'
const URL_B = 'https://assets.fixture.example/docs/b.pdf'
const URL_C = 'https://assets.fixture.example/docs/c.pdf'

function row(overrides: Partial<FeedDocumentRow> & Pick<FeedDocumentRow, 'id' | 'sourceUrl'>) {
  return {
    type: 'certificate',
    originalName: 'Certificat',
    storageObjectId: 1,
    ...overrides,
  } as const
}

function resolved(sourceUrl: string, overrides: Partial<ResolvedFeedDocument> = {}) {
  return {
    sourceUrl,
    type: 'certificate',
    originalName: 'Certificat',
    storageObjectId: 1,
    sizeBytes: 100,
    ...overrides,
  } satisfies ResolvedFeedDocument
}

test.group('Documents de flux — utilitaires', () => {
  test('urlFileName : dernier segment décodé, `null` si vide ou illisible', ({ assert }) => {
    assert.equal(urlFileName('https://x.example/docs/Fiche%20FSC.pdf?v=2'), 'Fiche FSC.pdf')
    assert.isNull(urlFileName('https://x.example/'))
    assert.isNull(urlFileName('pas une url'))
    assert.isNull(urlFileName('https://x.example/%E0%A4%A'))
  })

  test('feedDocumentName : nom du connecteur, sinon fichier de l’URL, sinon type', ({ assert }) => {
    const document = (name: string | null, url = URL_A): NormalizedDocument => ({
      url,
      type: 'certificate',
      name,
    })
    assert.equal(feedDocumentName(document('Certificat FSC')), 'Certificat FSC')
    assert.equal(feedDocumentName(document('  ')), 'a.pdf')
    assert.equal(feedDocumentName(document(null, 'https://x.example/')), 'certificate.pdf')
    assert.lengthOf(feedDocumentName(document('n'.repeat(300))), 255)
  })

  test('uniqueFeedDocuments : une URL une fois, la première l’emporte, ordre gardé', ({
    assert,
  }) => {
    const unique = uniqueFeedDocuments([
      { url: URL_A, type: 'certificate', name: 'premier' },
      { url: URL_B, type: 'other', name: null },
      { url: URL_A, type: 'other', name: 'second' },
    ])
    assert.deepEqual(
      unique.map((document) => [document.url, document.name]),
      [
        [URL_A, 'premier'],
        [URL_B, null],
      ]
    )
  })

  test('feedDocumentChanges : ajoute, recale et retire selon le flux', ({ assert }) => {
    const current = [
      row({ id: 1, sourceUrl: URL_A }),
      row({ id: 2, sourceUrl: URL_B }),
      row({ id: 3, sourceUrl: URL_C }),
    ]
    const changes = feedDocumentChanges(
      current,
      [URL_A, URL_B, 'https://new.example/d.pdf'],
      [
        resolved(URL_A),
        resolved(URL_B, { type: 'safety', originalName: 'Test batterie' }),
        resolved('https://new.example/d.pdf'),
      ]
    )
    assert.deepEqual(
      changes.insert.map((document) => document.sourceUrl),
      ['https://new.example/d.pdf']
    )
    assert.deepEqual(changes.update, [{ id: 2, type: 'safety', originalName: 'Test batterie' }])
    assert.deepEqual(
      changes.remove.map((document) => document.id),
      [3]
    )
  })

  test('feedDocumentChanges : une URL encore annoncée mais non copiée est gardée', ({ assert }) => {
    const changes = feedDocumentChanges([row({ id: 1, sourceUrl: URL_A })], [URL_A], [])
    assert.deepEqual(changes, { insert: [], update: [], remove: [] })
  })
})
