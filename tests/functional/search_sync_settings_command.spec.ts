import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import { SearchTaskFailedException } from '#exceptions/search_errors'
import SearchSyncSettings from '../../commands/search_sync_settings.js'
import { installFakeEngine } from '#tests/utils/fake_search_engine'

/**
 * `node ace search:sync-settings` : réapplique les réglages de l'index sans
 * réindexer, à la fin de chaque déploiement.
 */
test.group('Commande search:sync-settings', (group) => {
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('réapplique les réglages, sans réindexer', async ({ assert, cleanup }) => {
    const handle = installFakeEngine(true)
    cleanup(() => handle.restore())

    const command = await ace.create(SearchSyncSettings, [])
    await command.exec()

    assert.equal(command.exitCode, 0)
    assert.equal(handle.engine.settingsRefreshed, 1)
    assert.lengthOf(handle.engine.replaced, 0)
    assert.lengthOf(handle.engine.upserted, 0)
    command.assertLogMatches(/synchronisés/)
  })

  test('moteur désactivé : avertit et sort sans erreur', async ({ assert, cleanup }) => {
    const handle = installFakeEngine(false)
    cleanup(() => handle.restore())

    const command = await ace.create(SearchSyncSettings, [])
    await command.exec()

    assert.equal(command.exitCode, 0)
    assert.equal(handle.engine.settingsRefreshed, 0)
    command.assertLogMatches(/MEILISEARCH_HOST est absent/)
  })

  test('réglages refusés par le moteur : sort en échec', async ({ assert, cleanup }) => {
    const handle = installFakeEngine(true)
    cleanup(() => handle.restore())
    handle.engine.settingsError = new SearchTaskFailedException('invalid filterableAttributes')

    const command = await ace.create(SearchSyncSettings, [])
    await command.exec()

    assert.equal(command.exitCode, 1)
    assert.equal(handle.engine.settingsRefreshed, 1)
    command.assertLogMatches(/Réglages refusés/, 'stderr')
  })
})
