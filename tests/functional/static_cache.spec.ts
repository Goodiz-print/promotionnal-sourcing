import { existsSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'

/**
 * En-têtes `Cache-Control` servis par le middleware static (issue #331).
 * En test, Vite tourne en middleware et `public/assets/` n'existe pas : on y
 * dépose un faux fichier versionné le temps du groupe, et on ne supprime le
 * dossier que si c'est ce test qui l'a créé (un build local peut l'occuper).
 */
test.group('Fichiers statiques — Cache-Control', (group) => {
  const assetsDirectory = app.publicPath('assets')
  const assetFile = app.publicPath('assets/cache-test-Ab12Cd34.js')
  const serverBundleFile = app.publicPath('assets/server/cache-test-ssr.js')
  let createdAssetsDirectory = false

  group.setup(async () => {
    createdAssetsDirectory = !existsSync(assetsDirectory)
    await mkdir(app.publicPath('assets/server'), { recursive: true })
    await writeFile(assetFile, 'export default 1\n')
    await writeFile(serverBundleFile, 'export const secret = 1\n')

    return async () => {
      const targets = createdAssetsDirectory ? [assetsDirectory] : [assetFile, serverBundleFile]
      await Promise.all(targets.map((target) => rm(target, { recursive: true, force: true })))
    }
  })

  test('un fichier versionné de /assets/ est mis en cache un an, immuable', async ({ client }) => {
    const response = await client.get('/assets/cache-test-Ab12Cd34.js')

    response.assertStatus(200)
    response.assertHeader('cache-control', 'public, max-age=31536000, immutable')
  })

  test('un fichier hors /assets/ a un cache court avec revalidation', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/logo.png')

    response.assertStatus(200)
    response.assertHeader('cache-control', 'public, max-age=86400')
    assert.exists(response.header('etag'))
  })

  test('le bundle SSR sous /assets/server/ n’est jamais servi', async ({ client, assert }) => {
    const direct = await client.get('/assets/server/cache-test-ssr.js')
    const encoded = await client.get('/assets/%73erver/cache-test-ssr.js')

    direct.assertStatus(404)
    encoded.assertStatus(404)
    assert.notInclude(direct.text(), 'secret')
    assert.notInclude(encoded.text(), 'secret')
  })

  test('une page HTML n’est pas mise en cache public', async ({ client, assert }) => {
    const response = await client.get('/fr')

    response.assertStatus(200)
    assert.include(response.header('content-type'), 'text/html')
    assert.notInclude(response.header('cache-control') ?? '', 'public')
    assert.notInclude(response.header('cache-control') ?? '', 'immutable')
  })
})
