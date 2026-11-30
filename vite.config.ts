import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import adonisjs from '@adonisjs/vite/client'

export default defineConfig({
  plugins: [
    tailwindcss(),
    vue(),
    adonisjs({
      entryPoints: ['inertia/app.ts'],
      serverEntryPoints: ['inertia/ssr.ts'],
      reload: ['resources/views/**/*.edge'],
    }),
  ],

  resolve: {
    alias: {
      '~/': `${import.meta.dirname}/inertia/`,
      '@generated': `${import.meta.dirname}/.adonisjs/client/`,
      '#shared': `${import.meta.dirname}/shared`,
    },
  },

  // En test (`node ace test`, Vite en middleware), ni HMR ni surveillance des
  // fichiers : une modification de source pendant la suite navigateur
  // rechargerait la page en plein parcours et rendrait les tests instables.
  server:
    process.env.NODE_ENV === 'test'
      ? { hmr: false, watch: null }
      : { watch: { ignored: ['**/storage/**', '**/tmp/**'] } },
})
