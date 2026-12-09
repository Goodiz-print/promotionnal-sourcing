import { test } from '@japa/runner'
import {
  IMMUTABLE_ASSET_CACHE_CONTROL,
  PUBLIC_FILE_CACHE_CONTROL,
  isServerBundlePath,
  staticFileCacheControl,
} from '#shared/helpers/static_cache'

test.group('Cache des fichiers statiques — staticFileCacheControl', () => {
  const publicPath = '/app/build/public'

  test('un fichier versionné de /assets/ est immuable pour un an', ({ assert }) => {
    assert.equal(
      staticFileCacheControl(publicPath, '/app/build/public/assets/app-CuxKWy6f.js'),
      'public, max-age=31536000, immutable'
    )
    assert.equal(
      staticFileCacheControl(publicPath, '/app/build/public/assets/fonts/inter-Bx1.woff2'),
      IMMUTABLE_ASSET_CACHE_CONTROL
    )
  })

  test('les autres fichiers de public/ ont un cache court', ({ assert }) => {
    assert.equal(
      staticFileCacheControl(publicPath, '/app/build/public/logo.png'),
      'public, max-age=86400'
    )
    assert.equal(
      staticFileCacheControl(publicPath, '/app/build/public/img/hero.webp'),
      PUBLIC_FILE_CACHE_CONTROL
    )
  })

  test('un nom qui commence seulement par « assets » n’est pas versionné', ({ assert }) => {
    assert.equal(
      staticFileCacheControl(publicPath, '/app/build/public/assets-old/app.js'),
      PUBLIC_FILE_CACHE_CONTROL
    )
  })

  test('un dossier public terminé par « / » est accepté', ({ assert }) => {
    assert.equal(
      staticFileCacheControl(`${publicPath}/`, '/app/build/public/assets/app-CuxKWy6f.js'),
      IMMUTABLE_ASSET_CACHE_CONTROL
    )
  })

  test('un fichier hors du dossier public garde le cache court', ({ assert }) => {
    assert.equal(
      staticFileCacheControl(publicPath, '/app/build/public-assets/assets/app.js'),
      PUBLIC_FILE_CACHE_CONTROL
    )
  })

  test('le bundle SSR (nom fixe) sous /assets/server/ n’est pas immuable', ({ assert }) => {
    assert.equal(
      staticFileCacheControl(publicPath, '/app/build/public/assets/server/ssr.js'),
      PUBLIC_FILE_CACHE_CONTROL
    )
  })

  test('les chemins Windows sont comparés comme les autres', ({ assert }) => {
    assert.equal(
      staticFileCacheControl('C:\\app\\public', 'C:\\app\\public\\assets\\app-CuxKWy6f.js'),
      IMMUTABLE_ASSET_CACHE_CONTROL
    )
    assert.equal(
      staticFileCacheControl('C:\\app\\public', 'C:\\app\\public\\favicon.png'),
      PUBLIC_FILE_CACHE_CONTROL
    )
  })
})

test.group('Cache des fichiers statiques — isServerBundlePath', () => {
  test('le bundle SSR et son dossier sont reconnus', ({ assert }) => {
    assert.isTrue(isServerBundlePath('/assets/server/ssr.js'))
    assert.isTrue(isServerBundlePath('/assets/server'))
    assert.isTrue(isServerBundlePath('/assets/server/ssr.js?v=1'))
  })

  test('les URL déguisées sont normalisées avant comparaison', ({ assert }) => {
    assert.isTrue(isServerBundlePath('/assets/%73erver/ssr.js'))
    assert.isTrue(isServerBundlePath('//assets//server/ssr.js'))
    assert.isTrue(isServerBundlePath('/assets/./server/ssr.js'))
    assert.isTrue(isServerBundlePath('/img/../assets/server/ssr.js'))
    assert.isTrue(isServerBundlePath('/assets%2Fserver%2Fssr.js'))
  })

  test('les autres chemins ne sont pas bloqués', ({ assert }) => {
    assert.isFalse(isServerBundlePath('/assets/app-CuxKWy6f.js'))
    assert.isFalse(isServerBundlePath('/assets/server-CuxKWy6f.js'))
    assert.isFalse(isServerBundlePath('/server/ssr.js'))
    assert.isFalse(isServerBundlePath('/assets'))
    assert.isFalse(isServerBundlePath('/'))
  })

  test('un encodage invalide ne lève pas d’erreur', ({ assert }) => {
    assert.isFalse(isServerBundlePath('/assets/%E0'))
  })
})
