import env from '#start/env'
import { defineConfig, drivers } from '@adonisjs/queue'

export default defineConfig({
  default: env.get('QUEUE_DRIVER', 'database'),

  adapters: {
    database: drivers.database({
      connectionName: 'pg',
    }),
    sync: drivers.sync(),
  },

  worker: {
    // Par worker (#333) : ~10 pour `critical,default`, 2-3 pour `bulk` (docs/queue.md).
    concurrency: env.get('QUEUE_CONCURRENCY'),
    idleDelay: '2s',
    // Filet de sécurité des jobs sans `timeout` propre : chaque job à appel
    // externe déclare le sien, les imports le désactivent (`0`).
    timeout: '15m',
  },

  locations: ['./app/jobs/**/*.{ts,js}'],
})
