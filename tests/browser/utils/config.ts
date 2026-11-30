import env from '#start/env'
import { chromium } from 'playwright'
import { decoratorsCollection } from '@japa/browser-client'
import type { PluginConfig } from '@japa/browser-client/types'
import { hydrationDecorator } from '#tests/browser/utils/hydration'

/**
 * Configuration du plugin `@japa/browser-client` (suite `browser`).
 *
 * - `baseURL` : le serveur HTTP de test (`testUtils.httpServer()`), démarré
 *   dans le process Japa — `page.visit('/fr/login')` suffit.
 * - `node ace test browser --headed` ouvre une vraie fenêtre, `--slow=250`
 *   ralentit chaque action, `--devtools` ouvre les outils (débogage local).
 * - `visit()` attend l'hydratation de Vue (cf. `hydration.ts`).
 * - `BROWSER_EXECUTABLE_PATH` pointe un Chromium déjà installé quand sa version
 *   ne correspond pas à celle de Playwright (bac à sable, poste sans
 *   `playwright install`).
 * - Une trace Playwright est écrite dans `tmp/browser/traces` pour chaque test
 *   en échec (`pnpm exec playwright show-trace <fichier>`) ; la CI la publie en
 *   artefact.
 */
export function browserPluginConfig(): PluginConfig {
  decoratorsCollection.register(hydrationDecorator)
  return {
    runInSuites: ['browser'],
    contextOptions: {
      baseURL: `http://${env.get('HOST')}:${env.get('PORT')}`,
      locale: 'fr-FR',
      viewport: { width: 1440, height: 900 },
    },
    assertions: { timeout: 10_000 },
    tracing: {
      enabled: true,
      event: 'onError',
      cleanOutputDirectory: true,
      outputDirectory: 'tmp/browser/traces',
    },
    launcher: (options) =>
      chromium.launch({
        ...options,
        executablePath: process.env.BROWSER_EXECUTABLE_PATH || undefined,
      }),
  }
}
