import type { PlatformPermission } from './user.js'

/** Rubriques du back-office : une entrée de sidebar chacune, ses sections en sous-onglets. */
export type AdminSectionGroup =
  'overview' | 'accounts' | 'catalogue' | 'moderation' | 'trade' | 'ops' | 'compliance'

/** Section du back-office : une page d'index protégée par un droit plateforme. */
export interface AdminSection {
  key: string
  route: string
  permission: PlatformPermission
  group: AdminSectionGroup
}

/** Onglet d'une section, résolu pour la page courante (URL et libellé traduits). */
export interface AdminTab {
  key: string
  group: AdminSectionGroup
  href: string
  label: string
  active: boolean
}

/** Rubrique affichée dans la sidebar : cible = sa première section permise. */
export interface AdminTabGroup {
  key: AdminSectionGroup
  href: string
  active: boolean
  items: AdminTab[]
}
