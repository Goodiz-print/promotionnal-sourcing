import { test } from '@japa/runner'
import searchConfig from '#config/search'
import { ImageEmbeddingFailedError } from '#exceptions/image_search_errors'
import MistralImageEmbeddingProvider from '#services/image_embedding/mistral_image_embedding_provider'
import NullImageEmbeddingProvider from '#services/image_embedding/null_image_embedding_provider'
import type { HttpFetch, HttpResponseLike } from '#shared/types/image_embedding'

type Call = Parameters<HttpFetch>

const VECTOR = Array.from({ length: 4 }, (_, index) => index / 10)

function respond(body: unknown, status = 200): HttpResponseLike {
  return { ok: status < 400, status, json: async () => body }
}

function httpReturning(response: HttpResponseLike | Error, calls: Call[] = []): HttpFetch {
  return async (...call) => {
    calls.push(call)
    if (response instanceof Error) throw response
    return response
  }
}

test.group('MistralImageEmbeddingProvider', (group) => {
  group.each.setup(() => {
    const previous = { ...searchConfig.imageEmbedder }
    Object.assign(searchConfig.imageEmbedder, {
      model: 'multimodal-embed-test',
      url: 'https://embeddings.test/v1/embeddings',
      apiKey: 'secret-key',
      dimensions: 4,
    })
    return () => {
      Object.assign(searchConfig.imageEmbedder, previous)
    }
  })

  test('embedImage envoie l’image en data URL au modèle configuré', async ({ assert }) => {
    const calls: Call[] = []
    const provider = new MistralImageEmbeddingProvider(
      httpReturning(respond({ data: [{ embedding: VECTOR }] }), calls)
    )
    const image = Buffer.from('fake-jpeg')

    assert.deepEqual(await provider.embedImage(image), VECTOR)
    const [[url, init]] = calls
    assert.equal(url, 'https://embeddings.test/v1/embeddings')
    assert.equal(init.method, 'POST')
    assert.equal(init.headers.Authorization, 'Bearer secret-key')
    assert.deepEqual(JSON.parse(init.body), {
      model: 'multimodal-embed-test',
      input: [
        { type: 'image_url', image_url: `data:image/jpeg;base64,${image.toString('base64')}` },
      ],
    })
    assert.exists(init.signal)
  })

  test('embedText envoie le texte tel quel, dans le même espace', async ({ assert }) => {
    const calls: Call[] = []
    const provider = new MistralImageEmbeddingProvider(
      httpReturning(respond({ data: [{ embedding: VECTOR }] }), calls)
    )

    assert.deepEqual(await provider.embedText('gourde bleue'), VECTOR)
    assert.deepEqual(JSON.parse(calls[0][1].body).input, ['gourde bleue'])
  })

  test('expose le modèle et la dimension configurés', ({ assert }) => {
    const provider = new MistralImageEmbeddingProvider(httpReturning(respond({})))
    assert.equal(provider.model, 'multimodal-embed-test')
    assert.equal(provider.dimensions, 4)
  })

  test('une réponse HTTP en erreur est un échec, avec son code', async ({ assert }) => {
    const provider = new MistralImageEmbeddingProvider(httpReturning(respond({}, 429)))
    await assert.rejects(() => provider.embedText('gourde'), /HTTP 429/)
  })

  test('une erreur réseau ou un délai dépassé est un échec', async ({ assert }) => {
    const provider = new MistralImageEmbeddingProvider(httpReturning(new Error('timed out')))
    await assert.rejects(() => provider.embedImage(Buffer.from('x')), ImageEmbeddingFailedError)
  })

  test('un vecteur de mauvaise dimension ou une réponse illisible est rejeté', async ({
    assert,
  }) => {
    const wrongSize = new MistralImageEmbeddingProvider(
      httpReturning(respond({ data: [{ embedding: [1, 2] }] }))
    )
    await assert.rejects(() => wrongSize.embedText('gourde'), /unexpected response shape/)

    const unreadable = new MistralImageEmbeddingProvider(
      httpReturning({ ok: true, status: 200, json: async () => Promise.reject(new Error('html')) })
    )
    await assert.rejects(() => unreadable.embedText('gourde'), /unexpected response shape/)
  })
})

test.group('NullImageEmbeddingProvider', () => {
  test('refuse tout appel : la similarité est éteinte', async ({ assert }) => {
    const provider = new NullImageEmbeddingProvider()
    await assert.rejects(() => provider.embedImage(Buffer.from('x')), ImageEmbeddingFailedError)
    await assert.rejects(() => provider.embedText('gourde'), /disabled/)
    assert.equal(provider.model, '')
  })
})
