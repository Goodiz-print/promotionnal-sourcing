import { test } from '@japa/runner'
import {
  isProductPubliclyVisible,
  planVisibilityChanges,
  productVisibilityInputSql,
  productVisibilityRowsSql,
  toProductVisibilityInput,
  toProductVisibilityRow,
} from '#shared/helpers/product_visibility'
import type { ProductVisibilityInput, ProductVisibilityRow } from '#shared/types/product_visibility'

const VISIBLE: ProductVisibilityInput = {
  isActive: true,
  hasOrganization: true,
  organizationArchived: false,
  organizationRejected: false,
  productRejected: false,
}

function row(id: number, stored: boolean, input: Partial<ProductVisibilityInput> = {}) {
  return { ...VISIBLE, ...input, id, stored } satisfies ProductVisibilityRow
}

test.group('product_visibility — isProductPubliclyVisible', () => {
  test('visible : actif, organisation vivante, rien de rejeté', ({ assert }) => {
    assert.isTrue(isProductPubliclyVisible(VISIBLE))
  })

  test('chaque fait masque le produit à lui seul', ({ assert }) => {
    const hiding: Partial<ProductVisibilityInput>[] = [
      { isActive: false },
      { hasOrganization: false },
      { organizationArchived: true },
      { organizationRejected: true },
      { productRejected: true },
    ]
    hiding.forEach((fact) => assert.isFalse(isProductPubliclyVisible({ ...VISIBLE, ...fact })))
  })
})

test.group('product_visibility — planVisibilityChanges', () => {
  test('ne retient que les produits dont la valeur stockée est périmée', ({ assert }) => {
    const changes = planVisibilityChanges([
      row(1, false),
      row(2, true),
      row(3, true, { productRejected: true }),
      row(4, false, { isActive: false }),
    ])
    assert.deepEqual(changes, { show: [1], hide: [3] })
  })

  test('rien à écrire sans produit', ({ assert }) => {
    assert.deepEqual(planVisibilityChanges([]), { show: [], hide: [] })
  })
})

test.group('product_visibility — conversion des lignes SQL', () => {
  test('toProductVisibilityRow convertit les colonnes snake_case', ({ assert }) => {
    const converted = toProductVisibilityRow({
      id: '12',
      stored: true,
      is_active: true,
      has_organization: true,
      organization_archived: false,
      organization_rejected: true,
      product_rejected: false,
    })
    assert.deepEqual(converted, { ...VISIBLE, organizationRejected: true, id: 12, stored: true })
  })

  test('toProductVisibilityInput : un fait absent ou NULL vaut false', ({ assert }) => {
    const input = toProductVisibilityInput({ has_organization: null }, true)
    assert.deepEqual(input, {
      isActive: true,
      hasOrganization: false,
      organizationArchived: false,
      organizationRejected: false,
      productRejected: false,
    })
  })
})

test.group('product_visibility — requêtes', () => {
  test('productVisibilityRowsSql filtre selon le périmètre', ({ assert }) => {
    assert.include(productVisibilityRowsSql('products'), 'WHERE p.id = ANY(?)')
    assert.include(productVisibilityRowsSql('supplier'), 'WHERE p.supplier_id = ?')
    assert.include(productVisibilityRowsSql('organization'), 'WHERE s.organization_id = ?')
    assert.include(productVisibilityRowsSql('batch'), 'WHERE p.id > ? ORDER BY p.id LIMIT ?')
  })

  test('productVisibilityInputSql : pas de décision produit avant insertion', ({ assert }) => {
    assert.include(productVisibilityInputSql(null), 'false AS product_rejected')
    assert.notInclude(productVisibilityInputSql(null), "target_type = 'product'")
  })

  test('productVisibilityInputSql : identifiant numérique tronqué', ({ assert }) => {
    const sql = productVisibilityInputSql(42.7)
    assert.include(sql, "md.target_type = 'product' AND md.target_id = 42")
    assert.notInclude(sql, '42.7')
  })
})
