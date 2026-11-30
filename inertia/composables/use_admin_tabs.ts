import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import type { Data } from '@generated/data'
import { urlFor } from '~/client'
import { useI18n } from '~/i18n'
import { usePlatformPermissions } from '~/composables/use_platform_permissions'
import { isActivePath } from '#shared/helpers/navigation'
import { groupAdminTabs, resolveActiveTabs } from '#shared/helpers/admin_navigation'
import type { AdminSection } from '#shared/types/admin_navigation'

/**
 * Navigation du back-office, en deux niveaux : la sidebar affiche les rubriques
 * (pilotage, comptes, catalogue, modération et contenu, commerce, technique,
 * conformité) et chaque page affiche en sous-onglets (`BaseTabs`) les sections de
 * sa rubrique. Seules les sections dont le rôle plateforme porte le droit sont
 * affichées. L'onglet courant est déduit de l'URL de la page (`isActivePath`) ;
 * `/admin` étant le parent de toutes les autres sections, il n'est actif que si
 * aucun onglet plus précis ne l'est.
 */
export const ADMIN_SECTIONS: readonly AdminSection[] = [
  {
    key: 'dashboard',
    route: 'admin.dashboard',
    permission: 'backoffice.access',
    group: 'overview',
  },
  { key: 'demand', route: 'admin.demand.index', permission: 'monitoring.view', group: 'overview' },
  {
    key: 'organizations',
    route: 'admin.organizations.index',
    permission: 'organizations.view',
    group: 'accounts',
  },
  {
    key: 'supplierLinks',
    route: 'admin.supplier_links.index',
    permission: 'organizations.manage',
    group: 'accounts',
  },
  { key: 'users', route: 'admin.users.index', permission: 'users.view', group: 'accounts' },
  {
    key: 'agencies',
    route: 'admin.agency_reviews.index',
    permission: 'moderation.manage',
    group: 'accounts',
  },
  {
    key: 'products',
    route: 'admin.products.index',
    permission: 'products.view',
    group: 'catalogue',
  },
  {
    key: 'categories',
    route: 'admin.categories.index',
    permission: 'catalogue.manage',
    group: 'catalogue',
  },
  {
    key: 'attributes',
    route: 'admin.attributes.index',
    permission: 'catalogue.manage',
    group: 'catalogue',
  },
  {
    key: 'certifications',
    route: 'admin.certifications.index',
    permission: 'catalogue.manage',
    group: 'catalogue',
  },
  {
    key: 'markingTechniques',
    route: 'admin.marking_techniques.index',
    permission: 'catalogue.manage',
    group: 'catalogue',
  },
  {
    key: 'moderation',
    route: 'admin.moderation.index',
    permission: 'moderation.manage',
    group: 'moderation',
  },
  {
    key: 'messaging',
    route: 'admin.messaging.index',
    permission: 'moderation.manage',
    group: 'moderation',
  },
  {
    key: 'announcements',
    route: 'admin.announcements.index',
    permission: 'announcements.manage',
    group: 'moderation',
  },
  { key: 'ads', route: 'admin.ads.index', permission: 'ads.manage', group: 'moderation' },
  { key: 'rfqs', route: 'admin.rfqs.index', permission: 'trade.view', group: 'trade' },
  { key: 'quotes', route: 'admin.quotes.index', permission: 'trade.view', group: 'trade' },
  { key: 'orders', route: 'admin.orders.index', permission: 'trade.view', group: 'trade' },
  { key: 'ai', route: 'admin.ai.index', permission: 'ai.manage', group: 'ops' },
  { key: 'imports', route: 'admin.imports.index', permission: 'imports.manage', group: 'ops' },
  { key: 'queue', route: 'admin.queue.index', permission: 'queue.manage', group: 'ops' },
  { key: 'search', route: 'admin.search.index', permission: 'search.manage', group: 'ops' },
  { key: 'mail', route: 'admin.mail.index', permission: 'ops.manage', group: 'ops' },
  { key: 'inboundMail', route: 'admin.inbound_mail.index', permission: 'ops.manage', group: 'ops' },
  { key: 'storage', route: 'admin.storage.index', permission: 'ops.manage', group: 'ops' },
  { key: 'health', route: 'admin.health.index', permission: 'ops.manage', group: 'ops' },
  { key: 'consents', route: 'admin.consents.index', permission: 'audit.view', group: 'compliance' },
  { key: 'audit', route: 'admin.audit.index', permission: 'audit.view', group: 'compliance' },
]

export function useAdminTabs() {
  const page = usePage<Data.SharedProps>()
  const { t, locale } = useI18n()
  const { can } = usePlatformPermissions()

  /** Le back-office regroupe les pages Inertia `admin/*`. */
  const inBackOffice = computed(() => (page.component ?? '').startsWith('admin/'))

  const items = computed(() => {
    const currentUrl = page.url ?? ''
    const tabs = ADMIN_SECTIONS.filter((section) => can(section.permission)).map((section) => {
      const href = urlFor(section.route as 'admin.dashboard', { locale: locale.value })
      return {
        key: section.key,
        group: section.group,
        href,
        label: t(`admin.nav.${section.key}`),
        active: isActivePath(currentUrl, href),
      }
    })
    return resolveActiveTabs(tabs)
  })

  const groups = computed(() => groupAdminTabs(items.value))
  const activeGroup = computed(() => groups.value.find((group) => group.active) ?? null)
  const label = computed(() => t('admin.nav.label'))

  return { items, groups, activeGroup, inBackOffice, label }
}
