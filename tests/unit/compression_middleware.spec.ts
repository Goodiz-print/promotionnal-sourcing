import { test } from '@japa/runner'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { compressionFilter } from '#middleware/compression_middleware'

/** Couple requête/réponse Node, sans serveur : le filtre ne lit que les en-têtes. */
function exchange(url: string, headers: Record<string, string>) {
  const req = new IncomingMessage(new Socket())
  req.url = url
  const res = new ServerResponse(req)
  Object.entries(headers).forEach(([name, value]) => res.setHeader(name, value))
  return { req, res }
}

/**
 * Branchement de la règle pure dans le filtre du paquet : sans ces tests, un
 * flux SSE sans `no-transform` ou une réponse partielle pourraient repartir
 * compressés sans qu'aucun test functional ne le voie (Transmit envoie déjà
 * `no-transform`).
 */
test.group('compressionFilter', () => {
  test('accepte une page HTML', ({ assert }) => {
    const { req, res } = exchange('/fr', { 'Content-Type': 'text/html; charset=utf-8' })
    assert.isTrue(compressionFilter(req, res))
  })

  test('refuse un flux SSE, même sans Cache-Control: no-transform', ({ assert }) => {
    const { req, res } = exchange('/fr/flux', { 'Content-Type': 'text/event-stream' })
    assert.isFalse(compressionFilter(req, res))
  })

  test('refuse toute route du temps réel', ({ assert }) => {
    const { req, res } = exchange('/__transmit/subscribe', { 'Content-Type': 'application/json' })
    assert.isFalse(compressionFilter(req, res))
  })

  test('refuse une réponse partielle 206', ({ assert }) => {
    const { req, res } = exchange('/app.js', { 'Content-Type': 'text/javascript' })
    res.statusCode = 206
    assert.isFalse(compressionFilter(req, res))
  })

  test('refuse une image PNG', ({ assert }) => {
    const { req, res } = exchange('/og-fr.png', { 'Content-Type': 'image/png' })
    assert.isFalse(compressionFilter(req, res))
  })

  test("affaiblit l'ETag d'une réponse éligible, pas celui d'une réponse exclue", ({ assert }) => {
    const page = exchange('/fr', { 'Content-Type': 'text/html', 'ETag': '"abc"' })
    const image = exchange('/og.png', { 'Content-Type': 'image/png', 'ETag': '"def"' })

    compressionFilter(page.req, page.res)
    compressionFilter(image.req, image.res)

    assert.equal(page.res.getHeader('ETag'), 'W/"abc"')
    assert.equal(image.res.getHeader('ETag'), '"def"')
  })
})
