import { test } from '@japa/runner'
import ace from '@adonisjs/core/services/ace'
import app from '@adonisjs/core/services/app'
import SupplierFeedKeys from '../../commands/supplier_feed_keys.js'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import {
  FakeSupplierHttpClient,
  supplierFixture,
  withSupplierCredentials,
} from '#tests/utils/supplier_feed'

/** Flux Midocean de la fixture (prix fictifs), modifiables test par test. */
const feeds = () => supplierFixture('midocean', 'feeds') as Record<string, unknown>

/** Champs de prix des flux : leurs valeurs ne doivent jamais apparaître dans la sortie. */
const PRICE_KEYS = new Set(['price', 'next_price', 'setup', 'setup_repeat'])

/** Montants (« 2,10 ») des champs de prix d'un nœud JSON, à n'importe quelle profondeur. */
function priceValues(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(priceValues)
  if (node === null || typeof node !== 'object') return []
  return Object.entries(node).flatMap(([key, value]) =>
    PRICE_KEYS.has(key) && typeof value === 'string' && /\d[,.]\d/.test(value)
      ? [value]
      : priceValues(value)
  )
}

/** Lance la commande sur des flux « en cache » servis par un faux client. */
async function run(cached: Record<string, unknown>, args: string[] = ['midocean']) {
  app.container.swap(SupplierHttpClient, () => new FakeSupplierHttpClient(cached))
  try {
    const command = await ace.create(SupplierFeedKeys, args)
    await command.exec()
    const output = command.logger
      .getLogs()
      .map((log) => log.message)
      .join('\n')
    return { command, output }
  } finally {
    app.container.restore(SupplierHttpClient)
  }
}

test.group('supplier:feed-keys', (group) => {
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    const restore = withSupplierCredentials({ midoceanApiKey: 'fake-midocean-key' })
    return () => {
      restore()
      ace.ui.switchMode('normal')
    }
  })

  test('liste chaque clé réelle avec sa fréquence et la nature de ses valeurs', async ({
    assert,
  }) => {
    const { command, output } = await run(feeds())

    assert.equal(command.exitCode, 0)
    assert.match(output, /products \(products\/2\.0\?language=fr\) : \d+ clé\(s\)/)
    assert.match(output, /\[\]\.variants\[\]\.sku\s+7\s+string/)
    assert.match(output, /price\[\]\.valid_until\s+5\s+string/)
    assert.match(output, /print_techniques\[\]\.var_costs\[\]\.scales\[\]\.next_price/)
    command.assertLogMatches(/Clés absentes de nos types : aucune/)
  })

  test('valid_until, themes, top_seller, printable, type_of_products et catégories', async ({
    assert,
  }) => {
    const { output } = await run(feeds())

    assert.include(
      output,
      'price[].valid_until : 4 valeur(s) distincte(s) : 2098-01-31 (2), 2026-06-30 (1), 2098-03-31 (1), 9999-12-31 (1)'
    )
    assert.include(output, 'pricelist_valid_until : 1 valeur(s) distincte(s) : 9999-12-31 (1)')
    ;['[].themes', '[].top_seller', '[].printable', '[].type_of_products'].forEach((path) =>
      assert.include(output, `${path} : `)
    )
    assert.include(output, 'category_level2 : 0 fiche(s) dont les déclinaisons divergent')
  })

  test('n’affiche jamais une valeur de prix', async ({ assert }) => {
    const cached = feeds()
    const { output } = await run(cached)

    const prices = [...new Set(priceValues(cached))]
    assert.isAbove(prices.length, 5)
    prices.forEach((price) => assert.notInclude(output, price))
  })

  test('signale les clés que nos types ignorent', async ({ assert }) => {
    const cached = feeds()
    const pricelist = cached['/pricelist/2.0'] as { price: Array<Record<string, unknown>> }
    pricelist.price[0] = { ...pricelist.price[0], promo_flag: 'Y' }
    const { output } = await run(cached)

    assert.include(output, 'Clés absentes de nos types : price[].promo_flag')
  })

  test('cache vide : erreur, rien n’est téléchargé', async ({ assert }) => {
    const { command, output } = await run({})

    assert.equal(command.exitCode, 1)
    assert.include(output, 'Aucun flux en cache')
  })

  test('un seul flux en cache : analysé seul', async ({ assert }) => {
    const { command, output } = await run({ '/stock/2.0': feeds()['/stock/2.0'] })

    assert.equal(command.exitCode, 0)
    assert.match(output, /stock \(stock\/2\.0\) : \d+ clé\(s\)/)
    assert.notMatch(output, /products \(/)
  })

  test('fournisseur non pris en charge, langue inconnue ou clé absente : refusés', async ({
    assert,
  }) => {
    const unsupported = await run(feeds(), ['makito'])
    assert.equal(unsupported.command.exitCode, 1)
    const unknownLocale = await run(feeds(), ['midocean', '--locale=it'])
    assert.equal(unknownLocale.command.exitCode, 1)

    const restore = withSupplierCredentials({ midoceanApiKey: null })
    try {
      const { command, output } = await run(feeds())
      assert.equal(command.exitCode, 1)
      assert.include(output, 'MIDOCEAN_API_KEY manquant')
    } finally {
      restore()
    }
  })
})
