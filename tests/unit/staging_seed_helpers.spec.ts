import { test } from '@japa/runner'
import {
  buildStagingSeedSteps,
  formatStagingSeedStep,
  isStagingSeedAllowed,
  parseStagingSeedCatalogue,
  parseStagingSeedOptions,
  parseStagingSeedSupplier,
} from '#shared/helpers/staging_seed'
import type { StagingSeedInput, StagingSeedOptions } from '#shared/types/staging_seed'

const DEFAULT_INPUT: StagingSeedInput = {
  catalogue: 'full',
  supplier: 'all',
  except: '',
  skipDemo: false,
}

const DEFAULT_OPTIONS: StagingSeedOptions = {
  catalogue: { mode: 'full' },
  supplier: 'all',
  except: [],
  skipDemo: false,
}

test.group('parseStagingSeedCatalogue', () => {
  test('full, none et limit:<n>, casse et espaces ignorés', ({ assert }) => {
    assert.deepEqual(parseStagingSeedCatalogue('full'), { mode: 'full' })
    assert.deepEqual(parseStagingSeedCatalogue(' NONE '), { mode: 'none' })
    assert.deepEqual(parseStagingSeedCatalogue('limit:200'), { mode: 'limit', limit: 200 })
  })

  test('refuse une limite nulle, négative, décimale ou absente', ({ assert }) => {
    ;['limit:0', 'limit:-5', 'limit:1.5', 'limit:', 'limit', 'partial', ''].forEach((value) =>
      assert.isNull(parseStagingSeedCatalogue(value), value)
    )
  })
})

test.group('parseStagingSeedSupplier', () => {
  test('all ou une clé connue, casse et espaces ignorés', ({ assert }) => {
    assert.equal(parseStagingSeedSupplier('all'), 'all')
    assert.equal(parseStagingSeedSupplier(' MidOcean '), 'midocean')
  })

  test('refuse une clé inconnue', ({ assert }) => {
    assert.isNull(parseStagingSeedSupplier('acme'))
    assert.isNull(parseStagingSeedSupplier(''))
  })
})

test.group('parseStagingSeedOptions', () => {
  test('options par défaut', ({ assert }) => {
    assert.deepEqual(parseStagingSeedOptions(DEFAULT_INPUT), {
      options: DEFAULT_OPTIONS,
      errors: [],
    })
  })

  test('exclusion normalisée avec all', ({ assert }) => {
    const result = parseStagingSeedOptions({ ...DEFAULT_INPUT, except: 'PFConcept, makito' })

    assert.deepEqual(result.options?.except, ['pfconcept', 'makito'])
  })

  test('regroupe toutes les erreurs, sans options', ({ assert }) => {
    const result = parseStagingSeedOptions({
      catalogue: 'limit:0',
      supplier: 'acme',
      except: 'pfconcept,foo',
      skipDemo: true,
    })

    assert.isNull(result.options)
    assert.lengthOf(result.errors, 3)
    assert.match(result.errors[0], /--catalogue/)
    assert.match(result.errors[1], /--supplier .*acme/)
    assert.match(result.errors[2], /inconnu\(s\) : foo/)
  })

  test('refuse --except avec un seul fournisseur', ({ assert }) => {
    const result = parseStagingSeedOptions({
      ...DEFAULT_INPUT,
      supplier: 'midocean',
      except: 'pfconcept',
    })

    assert.isNull(result.options)
    assert.deepEqual(result.errors, ['--except ne s’utilise qu’avec --supplier=all'])
  })
})

test.group('buildStagingSeedSteps', () => {
  test('par défaut : démo, import complet, comptes, visibilité, réindexation', ({ assert }) => {
    const lines = buildStagingSeedSteps(DEFAULT_OPTIONS).map(formatStagingSeedStep)

    assert.deepEqual(lines, [
      'node ace db:seed --files=database/seeders/main_seeder',
      'node ace supplier:import all --full --force',
      'node ace db:seed --files=database/seeders/staging_account_seeder',
      'node ace product:refresh-visibility',
      'node ace search:reindex',
      'node ace search:reindex-admin',
    ])
  })

  test('limite et exclusion transmises à supplier:import', ({ assert }) => {
    const steps = buildStagingSeedSteps({
      ...DEFAULT_OPTIONS,
      catalogue: { mode: 'limit', limit: 50 },
      except: ['pfconcept', 'makito'],
    })

    assert.deepEqual(steps[1], {
      command: 'supplier:import',
      args: ['all', '--except=pfconcept,makito', '--limit=50', '--force'],
    })
  })

  test('sans démo ni import : comptes, visibilité et réindexation seulement', ({ assert }) => {
    const steps = buildStagingSeedSteps({
      ...DEFAULT_OPTIONS,
      catalogue: { mode: 'none' },
      skipDemo: true,
    })

    assert.deepEqual(
      steps.map((step) => step.command),
      ['db:seed', 'product:refresh-visibility', 'search:reindex', 'search:reindex-admin']
    )
  })
})

test.group('isStagingSeedAllowed', () => {
  test('toujours permis hors production', ({ assert }) => {
    assert.isTrue(isStagingSeedAllowed(false, undefined))
    assert.isTrue(isStagingSeedAllowed(false, 'https://example.com'))
  })

  test('en production, seulement si l’APP_URL désigne le staging', ({ assert }) => {
    assert.isTrue(isStagingSeedAllowed(true, 'https://ps-Staging.cleverapps.io/'))
    assert.isFalse(isStagingSeedAllowed(true, 'https://app.goodiz.fr'))
    assert.isFalse(isStagingSeedAllowed(true, undefined))
  })
})
