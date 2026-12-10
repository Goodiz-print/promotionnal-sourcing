import { defineConfig } from '@adonisjs/inertia'
import { shouldRenderOnServer } from '#shared/helpers/inertia_ssr'

const inertiaConfig = defineConfig({
  /**
   * Server-side rendering options.
   */
  ssr: {
    /**
     * Toggle SSR mode for Inertia pages.
     */
    enabled: true,

    /**
     * Entry file used by the SSR server build.
     */
    entrypoint: 'inertia/ssr.ts',

    /**
     * #347 : seules les pages publiques (SEO, premier affichage anonyme) sont
     * pré-rendues ; les pages connectées sont rendues côté client.
     */
    pages: (_ctx, page) => shouldRenderOnServer(page),
  },
})

export default inertiaConfig
