import { test } from '@japa/runner'
import {
  ADMIN_GROUP_ORDER,
  groupAdminTabs,
  resolveActiveTabs,
} from '#shared/helpers/admin_navigation'
import type { AdminSectionGroup, AdminTab } from '#shared/types/admin_navigation'

function tab(key: string, group: AdminSectionGroup, active = false): AdminTab {
  return { key, group, href: `/fr/admin/${key}`, label: key, active }
}

test.group('resolveActiveTabs', () => {
  test('garde le tableau de bord actif quand aucun onglet enfant ne l’est', ({ assert }) => {
    const tabs = resolveActiveTabs([tab('dashboard', 'overview', true), tab('users', 'accounts')])

    assert.deepEqual(
      tabs.map((t) => t.active),
      [true, false]
    )
  })

  test('désactive le tableau de bord quand un onglet enfant est actif', ({ assert }) => {
    const tabs = resolveActiveTabs([
      tab('dashboard', 'overview', true),
      tab('users', 'accounts', true),
    ])

    assert.deepEqual(
      tabs.map((t) => t.active),
      [false, true]
    )
  })
})

test.group('groupAdminTabs', () => {
  test('range les rubriques dans l’ordre défini, quel que soit l’ordre des onglets', ({
    assert,
  }) => {
    const groups = groupAdminTabs([
      tab('audit', 'compliance'),
      tab('users', 'accounts'),
      tab('dashboard', 'overview'),
    ])

    assert.deepEqual(
      groups.map((g) => g.key),
      ['overview', 'accounts', 'compliance']
    )
  })

  test('omet les rubriques sans onglet', ({ assert }) => {
    const groups = groupAdminTabs([tab('products', 'catalogue')])

    assert.deepEqual(
      groups.map((g) => g.key),
      ['catalogue']
    )
  })

  test('pointe vers le premier onglet de la rubrique', ({ assert }) => {
    const [group] = groupAdminTabs([tab('categories', 'catalogue'), tab('attributes', 'catalogue')])

    assert.equal(group.href, '/fr/admin/categories')
    assert.lengthOf(group.items, 2)
  })

  test('marque active la rubrique dont un onglet est actif', ({ assert }) => {
    const groups = groupAdminTabs([
      tab('products', 'catalogue'),
      tab('attributes', 'catalogue', true),
      tab('rfqs', 'trade'),
    ])

    assert.deepEqual(
      groups.map((g) => g.active),
      [true, false]
    )
  })

  test('ne renvoie rien sans onglet', ({ assert }) => {
    assert.deepEqual(groupAdminTabs([]), [])
    assert.lengthOf(ADMIN_GROUP_ORDER, 7)
  })
})
