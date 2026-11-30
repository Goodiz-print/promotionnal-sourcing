import type { AdminSectionGroup, AdminTab, AdminTabGroup } from '../types/admin_navigation.js'

/** Ordre d'affichage des rubriques du back-office dans la sidebar. */
export const ADMIN_GROUP_ORDER: readonly AdminSectionGroup[] = [
  'overview',
  'accounts',
  'catalogue',
  'moderation',
  'trade',
  'ops',
  'compliance',
]

/**
 * `/admin` (tableau de bord) est le parent de toutes les autres sections : il
 * n'est actif que si aucun onglet plus précis ne l'est.
 */
export function resolveActiveTabs(tabs: AdminTab[]): AdminTab[] {
  const childActive = tabs.some((tab) => tab.key !== 'dashboard' && tab.active)
  return tabs.map((tab) =>
    tab.key === 'dashboard' ? { ...tab, active: tab.active && !childActive } : tab
  )
}

/**
 * Regroupe les onglets par rubrique, dans l'ordre `ADMIN_GROUP_ORDER`. Une rubrique
 * sans onglet (aucun droit) est omise ; elle pointe vers son premier onglet et est
 * active dès qu'un de ses onglets l'est.
 */
export function groupAdminTabs(tabs: AdminTab[]): AdminTabGroup[] {
  const byGroup = Map.groupBy(tabs, (tab) => tab.group)
  return ADMIN_GROUP_ORDER.filter((group) => byGroup.has(group)).map((group) => {
    const items = byGroup.get(group) ?? []
    return {
      key: group,
      href: items[0].href,
      active: items.some((item) => item.active),
      items,
    }
  })
}
