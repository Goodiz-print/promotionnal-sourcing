import { test } from '@japa/runner'
import {
  assignSupplierPrefixes,
  buildInternalReference,
  normalizePrefixSource,
  planReferenceBackfill,
  pickReferencePrefix,
  referencePrefixCandidates,
  supplierFacingReference,
} from '#shared/helpers/product_reference'

test.group('product_reference — normalizePrefixSource', () => {
  test('retire accents, espaces et ponctuation, passe en majuscules', ({ assert }) => {
    assert.equal(normalizePrefixSource('PF Concept'), 'PFCONCEPT')
    assert.equal(normalizePrefixSource('Ébène & Co'), 'EBENECO')
    assert.equal(normalizePrefixSource('  3M-France '), '3MFRANCE')
  })

  test('renvoie une chaîne vide sans caractère exploitable', ({ assert }) => {
    assert.equal(normalizePrefixSource('— & !'), '')
  })
})

test.group('product_reference — referencePrefixCandidates', () => {
  test('3 caractères, puis 4… jusqu’à la longueur du nom', ({ assert }) => {
    assert.deepEqual(referencePrefixCandidates('Makito'), ['MAK', 'MAKI', 'MAKIT', 'MAKITO'])
  })

  test('borne la longueur à 8 caractères', ({ assert }) => {
    const candidates = referencePrefixCandidates('Inspirion International')
    assert.equal(candidates.at(-1), 'INSPIRIO')
    assert.lengthOf(candidates, 6)
  })

  test('complète un nom trop court par X', ({ assert }) => {
    assert.deepEqual(referencePrefixCandidates('3M'), ['3MX'])
  })

  test('replie un nom vide sur SUP', ({ assert }) => {
    assert.deepEqual(referencePrefixCandidates('***'), ['SUP'])
  })
})

test.group('product_reference — pickReferencePrefix', () => {
  test('prend les 3 premiers caractères quand ils sont libres', ({ assert }) => {
    assert.equal(pickReferencePrefix('PF Concept', new Set()), 'PFC')
  })

  test('allonge à 4 caractères en cas de collision', ({ assert }) => {
    assert.equal(pickReferencePrefix('PF Concept', new Set(['PFC'])), 'PFCO')
  })

  test('numérote la base quand tous les candidats sont pris', ({ assert }) => {
    assert.equal(pickReferencePrefix('3M', new Set(['3MX'])), '3MX2')
    assert.equal(pickReferencePrefix('3M', new Set(['3MX', '3MX2'])), '3MX3')
  })
})

test.group('product_reference — référence interne', () => {
  test('assemble préfixe et référence fournisseur', ({ assert }) => {
    assert.equal(buildInternalReference('PFC', '10234500'), 'PFC-10234500')
    assert.equal(buildInternalReference('MAK', 'ab 12'), 'MAK-ab 12')
    assert.notEqual(buildInternalReference('MAK', 'AB 12'), buildInternalReference('MAK', 'AB-12'))
    assert.notEqual(buildInternalReference('MAK', 'AB 12'), buildInternalReference('MAK', 'AB 12 '))
  })
})

test.group('product_reference — backfill', () => {
  test('attribue les préfixes dans l’ordre, le plus ancien garde 3 caractères', ({ assert }) => {
    const prefixes = assignSupplierPrefixes([
      { id: 1, name: 'PF Concept' },
      { id: 2, name: 'PFC Goodies' },
      { id: 3, name: 'Makito' },
    ])
    assert.deepEqual(
      [...prefixes.entries()],
      [
        [1, 'PFC'],
        [2, 'PFCG'],
        [3, 'MAK'],
      ]
    )
  })

  test('calcule référence fournisseur et interne, désambiguïse les doublons', ({ assert }) => {
    const rows = planReferenceBackfill(
      [
        { id: 10, supplierId: 1, source: '1023' },
        { id: 11, supplierId: 1, source: '1023' },
        { id: 12, supplierId: 2, source: '1023' },
      ],
      new Map([
        [1, 'PFC'],
        [2, 'MAK'],
      ])
    )
    assert.deepEqual(rows, [
      { id: 10, supplierReference: '1023', reference: 'PFC-1023' },
      { id: 11, supplierReference: '1023-11', reference: 'PFC-1023-11' },
      { id: 12, supplierReference: '1023', reference: 'MAK-1023' },
    ])
  })

  test('le suffixe ne retombe pas sur une référence existante', ({ assert }) => {
    const rows = planReferenceBackfill(
      [
        { id: 5, supplierId: 1, source: 'X-11' },
        { id: 10, supplierId: 1, source: 'X' },
        { id: 11, supplierId: 1, source: 'X' },
        { id: 12, supplierId: 1, source: 'X' },
      ],
      new Map([[1, 'PFC']])
    )
    assert.deepEqual(
      rows.map((row) => row.reference),
      ['PFC-X-11', 'PFC-X', 'PFC-X-11-2', 'PFC-X-12']
    )
    assert.lengthOf(new Set(rows.map((row) => row.reference)), rows.length)
  })

  test('tronque la référence fournisseur à 100 caractères, suffixe compris', ({ assert }) => {
    const long = 'A'.repeat(120)
    const [first, second] = planReferenceBackfill(
      [
        { id: 1, supplierId: 1, source: long },
        { id: 2, supplierId: 1, source: long },
      ],
      new Map([[1, 'PFC']])
    )
    assert.lengthOf(first.supplierReference, 100)
    assert.lengthOf(second.supplierReference, 100)
    assert.isTrue(second.supplierReference.endsWith('-2'))
  })
})

test.group('product_reference — supplierFacingReference', () => {
  test('référence fournisseur d’abord, référence interne entre parenthèses', ({ assert }) => {
    assert.equal(supplierFacingReference('1023', 'PFC-1023'), '1023 (PFC-1023)')
  })
})
