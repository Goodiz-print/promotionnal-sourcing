import { test } from '@japa/runner'
import {
  buildSupplierFacets,
  facetSupplierIds,
  visibleSupplierFacets,
} from '#shared/helpers/supplier_facet'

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

  const SUPPLIERS = [
    { id: 1, name: 'Éco Textile', count: 9 },
    { id: 2, name: 'Nordic Promo', count: 5 },
    { id: 3, name: 'Iberia Gifts', count: 2 },
    { id: 4, name: 'Vide', count: 0 },
  ]

  test('visibleSupplierFacets : les premiers, plus ceux cochés ; sans produit écartés', ({
    assert,
  }) => {
    const view = { selectedIds: [], query: '', limit: 2 }

    assert.deepEqual(visibleSupplierFacets(SUPPLIERS, view), {
      suppliers: SUPPLIERS.slice(0, 2),
      searchable: true,
    })
    // Cochés : affichés même au-delà de la limite ou sans produit.
    const selected = visibleSupplierFacets(SUPPLIERS, { ...view, selectedIds: [3, 4] })
    assert.deepEqual(
      selected.suppliers.map(({ id }) => id),
      [1, 2, 3, 4]
    )
    // Liste courte : pas de champ de recherche.
    assert.isFalse(visibleSupplierFacets(SUPPLIERS, { ...view, limit: 3 }).searchable)
  })

  test('visibleSupplierFacets : la recherche ignore accents, casse et limite', ({ assert }) => {
    const find = (query: string) =>
      visibleSupplierFacets(SUPPLIERS, { selectedIds: [], query, limit: 1 }).suppliers.map(
        ({ id }) => id
      )

    assert.deepEqual(find('eco'), [1])
    assert.deepEqual(find(' GIFTS '), [3])
    assert.deepEqual(find('i'), [1, 2, 3])
    assert.deepEqual(find('vide'), [])
    assert.deepEqual(find('zzz'), [])
  })

  test('visibleSupplierFacets : sans compteurs, tous les fournisseurs sont candidats', ({
    assert,
  }) => {
    const uncounted = SUPPLIERS.map((supplier) => ({ ...supplier, count: null }))

    const { suppliers } = visibleSupplierFacets(uncounted, { selectedIds: [], query: '', limit: 9 })

    assert.lengthOf(suppliers, 4)
  })
})
