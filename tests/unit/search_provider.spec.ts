import { test } from '@japa/runner'
import type { ApplicationService } from '@adonisjs/core/types'
import searchConfig from '#config/search'
import SearchProvider from '#providers/search_provider'

/** Application minimale : un conteneur qui ne rend que le logger, dont on relève les avertissements. */
function fakeApp() {
  const warnings: string[] = []
  const logger = { warn: (message: string) => void warnings.push(message) }
  const app = { container: { make: async () => logger } } as unknown as ApplicationService
  return { app, warnings }
}

test.group('SearchProvider — avertissement de configuration', (group) => {
  const initial = searchConfig.scoreDistributionMisconfigured
  group.each.teardown(() => {
    searchConfig.scoreDistributionMisconfigured = initial
  })

  test('variables de distribution inutilisables : un avertissement au démarrage', async ({
    assert,
  }) => {
    const { app, warnings } = fakeApp()
    searchConfig.scoreDistributionMisconfigured = true

    await new SearchProvider(app).ready()

    assert.lengthOf(warnings, 1)
    assert.include(warnings[0], 'SEARCH_EMBEDDER_SCORE_SIGMA')
  })

  test('configuration saine : aucun avertissement', async ({ assert }) => {
    const { app, warnings } = fakeApp()
    searchConfig.scoreDistributionMisconfigured = false

    await new SearchProvider(app).ready()

    assert.lengthOf(warnings, 0)
  })
})
