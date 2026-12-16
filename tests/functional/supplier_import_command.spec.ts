import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import SupplierImport from '../../commands/supplier_import.js'
import { withSupplierCredentials } from '#tests/utils/supplier_feed'

/**
 * Lance `supplier:import` sans aucun identifiant de flux : avec `all`, chaque
 * connecteur retenu est signalé « non configuré » et rien n'est appelé ni écrit.
 */
async function run(args: string[]) {
  const command = await ace.create(SupplierImport, args)
  await command.exec()
  const output = command.logger
    .getLogs()
    .map((log) => log.message)
    .join('\n')
  return { command, output }
}

test.group('supplier:import --except', (group) => {
  group.each.setup(() => {
    ace.ui.switchMode('raw')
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
      ace.ui.switchMode('normal')
    }
  })

  test('all sans --except : tous les connecteurs, PF Concept en dernier', async ({ assert }) => {
    const { command, output } = await run(['all', '--dry-run'])

    assert.equal(command.exitCode, 0)
    const order = ['passot', 'inspirion', 'makito', 'midocean', 'pfconcept'].map((key) =>
      output.indexOf(`${key} : non configuré`)
    )
    assert.notInclude(order, -1)
    assert.deepEqual(
      order,
      [...order].sort((a, b) => a - b)
    )
  })

  test('all --except : les connecteurs listés ne sont pas traités', async ({ assert }) => {
    const { command, output } = await run(['all', '--except=PFConcept, makito', '--dry-run'])

    assert.equal(command.exitCode, 0)
    assert.include(output, 'Ignoré(s) à la demande : pfconcept, makito')
    assert.include(output, 'passot : non configuré')
    assert.include(output, 'midocean : non configuré')
    assert.notInclude(output, 'pfconcept : non configuré')
    assert.notInclude(output, 'makito : non configuré')
  })

  test('connecteur inconnu dans --except : refusé, rien de traité', async ({ assert }) => {
    const { command, output } = await run(['all', '--except=makito,acme', '--dry-run'])

    assert.equal(command.exitCode, 1)
    assert.include(output, '--except : connecteur(s) inconnu(s) : acme')
    assert.notInclude(output, 'non configuré')
  })

  test('--except avec un seul connecteur : refusé', async ({ assert }) => {
    const { command, output } = await run(['midocean', '--except=makito', '--dry-run'])

    assert.equal(command.exitCode, 1)
    assert.include(output, '--except ne s’utilise qu’avec all')
  })

  test('connecteur inconnu : refusé', async ({ assert }) => {
    const { command, output } = await run(['acme', '--dry-run'])

    assert.equal(command.exitCode, 1)
    assert.include(output, 'Connecteur inconnu « acme »')
  })
})
