import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import StagingSeed from '../../commands/staging_seed.js'
import { useDatabase } from '#tests/utils/setup'
import { installFakeEngine } from '#tests/utils/fake_search_engine'
import { withSupplierCredentials } from '#tests/utils/supplier_feed'

/** Lance `staging:seed` et renvoie la commande et ses journaux (sous-commandes comprises). */
async function run(args: string[]) {
  const command = await ace.create(StagingSeed, args)
  await command.exec()
  const output = command.logger
    .getLogs()
    .map((log) => log.message)
    .join('\n')
  return { command, output }
}

test.group('Commande staging:seed', (group) => {
  useDatabase(group)

  group.each.setup(() => {
    ace.ui.switchMode('raw')
    const handle = installFakeEngine(false)
    const restore = withSupplierCredentials({
      pfconceptFeedCode: null,
      passotApiKey: null,
      inspirionApiKey: null,
      makitoEmail: null,
      makitoPassword: null,
      midoceanApiKey: null,
    })
    return () => {
      restore()
      handle.restore()
      ace.ui.switchMode('normal')
    }
  })

  test('--dry-run : liste les étapes, avec exclusion, sans rien lancer', async ({ assert }) => {
    const { command, output } = await run(['--except=pfconcept,makito', '--skip-demo', '--dry-run'])

    assert.equal(command.exitCode, 0)
    assert.include(output, 'node ace supplier:import all --except=pfconcept,makito --full --force')
    assert.include(output, 'node ace search:reindex-admin')
    assert.notInclude(output, 'main_seeder')
    assert.notInclude(output, 'Étape 1/')
  })

  test('options invalides : sort en code 1 avant toute étape', async ({ assert }) => {
    const { command, output } = await run(['--supplier=midocean', '--except=pfconcept,acme'])

    assert.equal(command.exitCode, 1)
    assert.include(output, 'inconnu(s) : acme')
    assert.include(output, '--except ne s’utilise qu’avec --supplier=all')
    assert.notInclude(output, 'Étape 1/')
  })

  test('sans import ni démo : lance les étapes restantes et réussit', async ({ assert }) => {
    const { command, output } = await run(['--catalogue=none', '--skip-demo'])

    assert.equal(command.exitCode, 0)
    assert.include(
      output,
      'Étape 1/4 : node ace db:seed --files=database/seeders/staging_account_seeder'
    )
    assert.include(output, 'Étape 4/4 : node ace search:reindex-admin')
    assert.include(output, 'Seed du staging terminé.')
  })

  test('une étape en échec n’arrête pas les suivantes ; sortie en code 1', async ({ assert }) => {
    const { command, output } = await run([
      '--supplier=midocean',
      '--catalogue=limit:1',
      '--skip-demo',
    ])

    assert.equal(command.exitCode, 1)
    assert.include(output, 'Étape 5/5 : node ace search:reindex-admin')
    assert.include(
      output,
      'Étape(s) en échec : node ace supplier:import midocean --limit=1 --force'
    )
    assert.notInclude(output, 'Seed du staging terminé.')
  })
})
