import { test } from '@japa/runner'
import { buildSupplierFacets, facetSupplierIds } from '#shared/helpers/supplier_facet'

test.group('Facette fournisseur — helpers', () => {
  test('facetSupplierIds : les plus fournis, bornés, plus ceux déjà cochés', ({ assert }) => {
    const counts = { '1': 4, '2': 9, '3': 0, '4': 6 }

    assert.deepEqual(facetSupplierIds(counts, [], 2), [2, 4])
    // Un fournisseur coché reste proposé, même hors du haut de liste ou sans produit.
    assert.deepEqual(facetSupplierIds(counts, [3, 2], 2), [2, 4, 3])
    assert.deepEqual(facetSupplierIds({}, [], 5), [])
  })

  test('buildSupplierFacets : du plus fourni au moins fourni, puis par nom', ({ assert }) => {
    const names = { 1: 'Zeta', 2: 'Alpha', 4: 'Beta' }

    assert.deepEqual(buildSupplierFacets(names, { '1': 5, '2': 5 }), [
      { id: 2, name: 'Alpha', count: 5 },
      { id: 1, name: 'Zeta', count: 5 },
      { id: 4, name: 'Beta', count: 0 },
    ])
  })

  test('buildSupplierFacets : sans compteurs, ordre par nom et count null', ({ assert }) => {
    assert.deepEqual(buildSupplierFacets({ 1: 'Zeta', 2: 'Alpha' }, null), [
      { id: 2, name: 'Alpha', count: null },
      { id: 1, name: 'Zeta', count: null },
    ])
    assert.deepEqual(buildSupplierFacets({}, { '9': 3 }), [])
  })
})
