import app from '@adonisjs/core/services/app'
import { defineConfig } from '@adonisjs/static'
import { staticFileCacheControl } from '#shared/helpers/static_cache'

/**
 * Configuration options to tweak the static files middleware.
 * The complete set of options are documented on the
 * official documentation website.
 *
 * https://docs.adonisjs.com/guides/basics/static-file-server
 */
const staticServerConfig = defineConfig({
  /**
   * Enable or disable static file serving middleware.
   */
  enabled: true,

  /**
   * Generate ETag headers for client/proxy caching.
   */
  etag: true,

  /**
   * Include Last-Modified headers for conditional requests.
   */
  lastModified: true,

  /**
   * Policy for files starting with a dot.
   */
  dotFiles: 'ignore',

  /**
   * `Cache-Control` par fichier (issue #331) : un an et `immutable` pour les
   * fichiers versionnés de `/assets/` (Vite), un jour pour le reste de
   * `public/`. Posé ici, il prend le pas sur celui que `send` calculerait
   * (`public, max-age=0`). Les pages HTML et réponses Inertia ne passent pas
   * par ce middleware et ne sont donc pas concernées.
   */
  headers: (path) => ({
    'Cache-Control': staticFileCacheControl(app.publicPath(), path),
  }),
})

export default staticServerConfig
