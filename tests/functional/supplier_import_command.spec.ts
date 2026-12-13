import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import app from '@adonisjs/core/services/app'
import SupplierImport from '../../commands/supplier_import.js'
import Product from '#models/product'
import SupplierConnectorRegistry from '#services/supplier_feed/supplier_connector_registry'
import { useDatabase } from '#tests/utils/setup'
import {
  InMemorySupplierConnector,
  normalizedProduct,
  normalizedVariant,
} from '#tests/utils/supplier_feed'
import type { NormalizedProduct } from '#shared/types/supplier_feed'

/**
 * Lance `supplier:import pfconcept` sur un connecteur en mémoire : le vrai
 * registre est conservé, seul le connecteur résolu est remplacé.
 */
async function run(products: NormalizedProduct[], args: string[] = ['pfconcept', '--dry-run']) {
  const registry = await app.container.make(SupplierConnectorRegistry)
  const connector = new InMemorySupplierConnector(products)
  registry.get = () => connector
  app.container.swap(SupplierConnectorRegistry, () => registry)
  try {
    const command = await ace.create(SupplierImport, args)
    await command.exec()
    const output = command.logger
      .getLogs()
      .map((log) => log.message)
      .join('\n')
    return { command, output }
  } finally {
    app.container.restore(SupplierConnectorRegistry)
  }
}

/** Fiche dont les déclinaisons portent les tailles données. */
function sizedProduct(sizes: string[]): NormalizedProduct {
  return normalizedProduct({
    externalId: 'EXT-CMD-SIZE',
    variants: sizes.map((sizeLabel) =>
      normalizedVariant({ sku: `EXT-CMD-${sizeLabel}`, sizeLabel })
    ),
  })
}

test.group('supplier:import — bilan', (group) => {
  useDatabase(group, { seed: 'full' })

  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('dry-run : signale les tailles non reconnues, sans rien écrire', async ({ assert }) => {
    const { command, output } = await run([sizedProduct(['M', '38', 'XL/XX'])])

    assert.equal(command.exitCode, 0)
    assert.include(output, 'Tailles non reconnues : 38 | XL/XX')
    assert.isNull(await Product.findBy('externalId', 'EXT-CMD-SIZE'))
  })

  test('toutes les tailles reconnues : aucun avertissement de taille', async ({ assert }) => {
    const { command, output } = await run([sizedProduct(['S', 'M/L'])])

    assert.equal(command.exitCode, 0)
    assert.notInclude(output, 'Tailles non reconnues')
  })
})
