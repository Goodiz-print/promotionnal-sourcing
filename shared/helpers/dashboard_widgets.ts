import {
  ADMIN_DASHBOARD_WIDGETS,
  type AdminDashboardWidget,
  ORGANIZATION_DASHBOARD_WIDGETS,
  type DashboardKind,
  type DashboardWidgetKey,
  type DashboardWidgetState,
  type MergeDashboardLayoutInput,
  type OrganizationDashboardWidget,
  type ResolveDashboardLayoutInput,
} from '#shared/types/dashboard'
import { platformRoleHasPermission } from '#shared/helpers/platform_permissions'
import type { OrganizationKind } from '#shared/types/organization'
import type { PlatformPermission, PlatformRole } from '#shared/types/user'

/** Widgets de chaque tableau de bord, dans leur ordre par défaut. */
export const DASHBOARD_WIDGET_CATALOG: Record<DashboardKind, readonly DashboardWidgetKey[]> = {
  admin: ADMIN_DASHBOARD_WIDGETS,
  organization: ORGANIZATION_DASHBOARD_WIDGETS,
}

/**
 * Widgets masqués tant que l'utilisateur ne les a pas activés : les KPI du
 * back-office, coûteux à calculer et rarement consultés.
 */
const HIDDEN_BY_DEFAULT: ReadonlySet<DashboardWidgetKey> = new Set(['kpis'])

export function isWidgetVisibleByDefault(key: DashboardWidgetKey): boolean {
  return !HIDDEN_BY_DEFAULT.has(key)
}

/** Widgets du tableau de bord d'organisation selon son type (`both` : les deux). */
const ORGANIZATION_WIDGETS_BY_KIND: Record<OrganizationKind, OrganizationDashboardWidget[]> = {
  buyer: ['buyerSummary'],
  supplier: ['supplierSummary'],
  both: ['buyerSummary', 'supplierSummary'],
}

export function organizationDashboardWidgets(
  kind: OrganizationKind
): OrganizationDashboardWidget[] {
  return [...ORGANIZATION_WIDGETS_BY_KIND[kind]]
}

/** Droit qui ouvre chaque widget du back-office (compteurs : tout rôle du back-office). */
const ADMIN_WIDGET_PERMISSION: Record<AdminDashboardWidget, PlatformPermission> = {
  counters: 'backoffice.access',
  platformHealth: 'ops.manage',
  queueHealth: 'queue.manage',
  kpis: 'monitoring.view',
}

/**
 * Le rôle plateforme ouvre-t-il ce widget du back-office ? Règle de l'ability
 * `canViewAdminDashboardWidget` : sans rôle plateforme, aucun widget.
 */
export function platformRoleSeesAdminWidget(
  role: PlatformRole | null | undefined,
  widget: AdminDashboardWidget
): boolean {
  return platformRoleHasPermission(role, ADMIN_WIDGET_PERMISSION[widget])
}

/**
 * Disposition affichée : l'ordre et la visibilité enregistrés, privés des
 * widgets inconnus du catalogue ou auxquels l'utilisateur n'a plus droit ; les
 * widgets jamais réglés (nouveaux, ou devenus accessibles) viennent à la fin,
 * avec leur visibilité par défaut.
 */
export function resolveDashboardLayout(input: ResolveDashboardLayoutInput): DashboardWidgetState[] {
  const allowed = new Set(
    DASHBOARD_WIDGET_CATALOG[input.kind].filter((key) => input.available.includes(key))
  )
  const kept = uniqueByKey(input.saved ?? []).filter((widget) => allowed.has(widget.key))
  const known = new Set(kept.map((widget) => widget.key))
  const added = [...allowed]
    .filter((key) => !known.has(key))
    .map((key) => ({ key, visible: isWidgetVisibleByDefault(key) }))
  return [...kept.map(({ key, visible }) => ({ key, visible })), ...added]
}

/**
 * Disposition à enregistrer : celle envoyée par le panneau (ordre et
 * visibilité), suivie des réglages enregistrés des widgets qu'il ne montrait
 * pas (droit retiré, autre type d'organisation), pour les retrouver le jour où
 * ils redeviennent accessibles. Les clés hors catalogue sont abandonnées.
 */
export function mergeDashboardLayout(input: MergeDashboardLayoutInput): DashboardWidgetState[] {
  const catalog = DASHBOARD_WIDGET_CATALOG[input.kind]
  const submitted = uniqueByKey(input.submitted)
  const sent = new Set(submitted.map((widget) => widget.key))
  const kept = uniqueByKey(input.saved ?? []).filter(
    (widget) => catalog.includes(widget.key) && !sent.has(widget.key)
  )
  return [...submitted, ...kept].map(({ key, visible }) => ({ key, visible }))
}

/** Première occurrence de chaque clé (une disposition enregistrée ne doit pas en répéter). */
function uniqueByKey(widgets: readonly DashboardWidgetState[]): DashboardWidgetState[] {
  return widgets.filter(
    (widget, index) => widgets.findIndex((other) => other.key === widget.key) === index
  )
}

export function isWidgetVisible(
  layout: readonly DashboardWidgetState[],
  key: DashboardWidgetKey
): boolean {
  return layout.some((widget) => widget.key === key && widget.visible)
}

/** Clés des widgets visibles, dans l'ordre d'affichage. */
export function visibleWidgetKeys<Key extends DashboardWidgetKey>(
  layout: readonly DashboardWidgetState<Key>[]
): Key[] {
  return layout.filter((widget) => widget.visible).map((widget) => widget.key)
}

/**
 * Déplace le widget d'`index` de `delta` rangs (−1 : monter, +1 : descendre).
 * Hors bornes, la disposition est rendue inchangée (copie).
 */
export function moveWidget<Widget>(
  layout: readonly Widget[],
  index: number,
  delta: number
): Widget[] {
  const target = index + delta
  const outOfBounds = index < 0 || index >= layout.length || target < 0 || target >= layout.length
  if (outOfBounds) return [...layout]
  const next = [...layout]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}
