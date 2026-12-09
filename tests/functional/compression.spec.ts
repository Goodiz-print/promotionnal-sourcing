import { test } from '@japa/runner'
import http, { type IncomingHttpHeaders } from 'node:http'
import { useDatabase } from '#tests/utils/setup'

const ACCEPT_ALL = 'gzip, deflate, br'

/**
 * En-têtes d'une réponse qui ne se termine jamais (flux SSE) : la requête est
 * abandonnée dès leur réception. Le client de test attendrait la fin du corps.
 */
function headersOf(path: string): Promise<IncomingHttpHeaders> {
  const url = `http://${process.env.HOST}:${process.env.PORT}${path}`
  return new Promise((resolve, reject) => {
    const request = http.get(url, { headers: { 'Accept-Encoding': ACCEPT_ALL } }, (response) => {
      resolve(response.headers)
      request.destroy()
    })
    request.on('error', reject)
  })
}

/** Compression des réponses HTTP (issue #332, ADR 0008). */
test.group('Compression des réponses HTTP', (group) => {
  useDatabase(group)

  test('une page HTML demandée avec gzip revient compressée en gzip', async ({ client }) => {
    const response = await client.get('/fr/login').header('Accept-Encoding', 'gzip')

    response.assertStatus(200)
    response.assertHeader('content-encoding', 'gzip')
    response.assertHeader('vary', 'Accept-Encoding')
  })

  test('brotli est préféré quand le navigateur le propose', async ({ client }) => {
    const response = await client.get('/fr/login').header('Accept-Encoding', ACCEPT_ALL)

    response.assertStatus(200)
    response.assertHeader('content-encoding', 'br')
  })

  test('sans Accept-Encoding, la page part en clair', async ({ client, assert }) => {
    const response = await client.get('/fr/login').header('Accept-Encoding', 'identity')

    response.assertStatus(200)
    assert.notProperty(response.headers(), 'content-encoding')
  })

  test('la réponse JSON Inertia est compressée', async ({ client }) => {
    const response = await client.get('/fr/login').header('Accept-Encoding', 'gzip').withInertia()

    response.assertStatus(200)
    response.assertHeader('content-encoding', 'gzip')
  })

  test('un SVG statique est compressé, une image PNG ne l’est pas', async ({ client, assert }) => {
    const svg = await client.get('/favicon.svg').header('Accept-Encoding', 'gzip')
    const png = await client.get('/og-fr.png').header('Accept-Encoding', 'gzip')

    svg.assertHeader('content-encoding', 'gzip')
    png.assertStatus(200)
    assert.notProperty(png.headers(), 'content-encoding')
  })

  test('un asset compressé porte un ETag faible et se revalide en 304', async ({
    client,
    assert,
  }) => {
    const first = await client.get('/favicon.svg').header('Accept-Encoding', 'gzip')
    const etag = String(first.headers()['etag'])
    assert.match(etag, /^W\//)

    const second = await client
      .get('/favicon.svg')
      .header('Accept-Encoding', 'gzip')
      .header('If-None-Match', etag)
    second.assertStatus(304)
  })

  test('une requête Range reçoit une tranche non compressée', async ({ client, assert }) => {
    const response = await client
      .get('/favicon.svg')
      .header('Accept-Encoding', 'gzip')
      .header('Range', 'bytes=0-1499')

    response.assertStatus(206)
    assert.notProperty(response.headers(), 'content-encoding')
    assert.equal(response.headers()['content-length'], '1500')
  })

  test('une réponse sous le seuil de 1 Ko reste en clair', async ({ client, assert }) => {
    const response = await client.get('/health').header('Accept-Encoding', 'gzip')

    response.assertStatus(200)
    assert.notProperty(response.headers(), 'content-encoding')
  })

  test('le flux temps réel /__transmit/events reste un SSE non compressé', async ({ assert }) => {
    const headers = await headersOf('/__transmit/events?uid=compression-test')

    assert.match(String(headers['content-type']), /^text\/event-stream/)
    assert.notProperty(headers, 'content-encoding')
  })
})
