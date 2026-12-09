import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import type { NavigationItemType } from '#shared/types/navigation'
import { platformRoleHasPermission } from '#shared/helpers/platform_permissions'
import type { PlatformRole } from '#shared/types/user'

const translations: Record<string, string> = {
  'common.nav.main': 'Navigation principale',
  'common.nav.dashboard': 'Tableau de bord',
  'common.nav.catalogue': 'Catalogue',
  'common.nav.suppliers': 'Fournisseurs',
  'common.nav.rfqs': 'Mes demandes de devis',
  'common.nav.members': 'Membres',
  'common.nav.groups.explore': 'Explorer',
  'common.nav.groups.buying': 'Achats',
  'common.nav.groups.organization': 'Organisation',
  'admin.nav.dashboard': 'Tableau de bord',
  'admin.nav.users': 'Utilisateurs',
  'admin.nav.products': 'Produits',
  'admin.nav.rfqs': 'Demandes de devis',
  'admin.nav.quotes': 'Devis',
  'admin.nav.orders': 'Commandes',
  'admin.nav.audit': "Journal d'audit",
  'admin.nav.groups.overview': 'Pilotage',
  'admin.nav.groups.accounts': 'Comptes',
  'admin.nav.groups.catalogue': 'Catalogue',
  'admin.nav.groups.moderation': 'Modération et contenu',
  'admin.nav.groups.trade': 'Commerce',
  'admin.nav.groups.ops': 'Technique',
  'admin.nav.groups.compliance': 'Conformité',
}

const pageState: {
  url: string
  component: string
  platformRole: string
  navigation: NavigationItemType[]
} = {
  platformRole: 'admin',
  url: '/fr',
  component: 'dashboard/show',
  navigation: [],
}

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({
    url: pageState.url,
    component: pageState.component,
    props: {
      locale: 'fr',
      supportedLocales: ['fr', 'en'],
      translations,
      navigation: pageState.navigation,
      user: { platformRole: pageState.platformRole },
    },
  }),
}))
vi.mock('~/client', () => ({
  urlFor: (name: string, params: { locale: string }) =>
    `/${params.locale}/${name.replace('.index', '').replace('.show', '')}`,
}))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    props: ['href'],
    template: '<a :href="href" :aria-current="$attrs[\'aria-current\']"><slot /></a>',
  },
}))

/* Navigation en cours, pilotée par les tests du spinner. */
const navigationLoading = ref(false)
const navigationTarget = ref<string | null>(null)
vi.mock('~/composables/use_navigation_loading', () => ({
  useNavigationLoading: () => ({ loading: navigationLoading, targetUrl: navigationTarget }),
}))

const { default: AppNav } = await import('~/components/app_nav.vue')
const { ADMIN_SECTIONS } = await import('~/composables/use_admin_tabs')

function permittedGroups(role: PlatformRole): Set<string> {
  return new Set(
    ADMIN_SECTIONS.filter((section) => platformRoleHasPermission(role, section.permission)).map(
      (section) => section.group
    )
  )
}

function item(key: string, route: NavigationItemType['route']): NavigationItemType {
  return { key, route, labelKey: `common.nav.${key}` }
}

describe('AppNav', () => {
  beforeEach(() => {
    pageState.url = '/fr'
    pageState.component = 'dashboard/show'
    pageState.platformRole = 'admin'
    pageState.navigation = []
    navigationLoading.value = false
    navigationTarget.value = null
  })

  it("remplace le menu par les rubriques d'administration dans le back-office", () => {
    pageState.component = 'admin/dashboard'
    pageState.navigation = [
      item('dashboard', 'dashboard.show'),
      item('rfqs', 'rfqs.index'),
      item('supplierProducts', 'supplier.products.index'),
      item('admin', 'admin.dashboard'),
    ]

    const labels = mount(AppNav)
      .findAll('a')
      .map((link) => link.text())

    expect(labels).toHaveLength(permittedGroups('admin').size)
    expect(labels).toEqual([
      'Pilotage',
      'Comptes',
      'Catalogue',
      'Modération et contenu',
      'Commerce',
      'Technique',
      'Conformité',
    ])
    expect(labels).not.toContain('Mes demandes de devis')
  })

  it('ne montre que les rubriques permises par le rôle plateforme', () => {
    pageState.component = 'admin/dashboard'
    pageState.platformRole = 'support'

    const labels = mount(AppNav)
      .findAll('a')
      .map((link) => link.text())

    expect(labels).toHaveLength(permittedGroups('support').size)
    expect(labels).not.toContain('Conformité')
    expect(labels).toContain('Comptes')
  })

  it('marque active la rubrique de la section courante et pointe vers sa première section', () => {
    pageState.component = 'admin/categories/index'
    pageState.url = '/fr/admin.categories'

    const links = mount(AppNav).findAll('a')
    const active = links.filter((link) => link.attributes('aria-current') === 'page')

    expect(active.map((link) => link.text())).toEqual(['Catalogue'])
    expect(active[0].attributes('href')).toBe('/fr/admin.products')
  })

  it('garde toutes les entrées hors du back-office', () => {
    pageState.navigation = [item('rfqs', 'rfqs.index'), item('admin', 'admin.dashboard')]

    expect(mount(AppNav).findAll('a')).toHaveLength(2)
  })

  it('affiche les entrées fournies par le serveur, traduites', () => {
    pageState.navigation = [item('catalogue', 'products.index'), item('rfqs', 'rfqs.index')]

    const wrapper = mount(AppNav)

    expect(wrapper.findAll('a').map((link) => link.text())).toEqual([
      'Catalogue',
      'Mes demandes de devis',
    ])
  })

  it("n'affiche aucune entrée quand le serveur n'en fournit pas", () => {
    expect(mount(AppNav).findAll('a')).toHaveLength(0)
  })

  it("marque l'entrée de la page courante (et de ses pages enfants) comme active", () => {
    pageState.url = '/fr/rfqs/12?tab=items'
    pageState.navigation = [item('catalogue', 'products.index'), item('rfqs', 'rfqs.index')]

    const links = mount(AppNav).findAll('a')

    expect(links[0].attributes('aria-current')).toBeUndefined()
    expect(links[1].attributes('aria-current')).toBe('page')
  })

  it('ne confond pas deux routes dont les chemins partagent un préfixe', () => {
    pageState.url = '/fr/rfqs-archive'
    pageState.navigation = [item('rfqs', 'rfqs.index')]

    expect(mount(AppNav).find('a').attributes('aria-current')).toBeUndefined()
  })

  it('passe en colonne en orientation verticale', () => {
    const wrapper = mount(AppNav, { props: { orientation: 'vertical' } })

    expect(wrapper.find('nav').classes()).toContain('flex-col')
  })
})

describe('AppNav — groupes', () => {
  it('regroupe les entrées par domaine avec un titre de groupe quand il y en a plusieurs', () => {
    pageState.navigation = [
      item('dashboard', 'dashboard.show'),
      item('rfqs', 'rfqs.index'),
      item('members', 'organization.members'),
    ]

    const wrapper = mount(AppNav)
    const groupLabels = wrapper.findAll('p').map((p) => p.text())

    expect(groupLabels).toEqual(['Explorer', 'Achats', 'Organisation'])
    expect(wrapper.findAll('a svg')).toHaveLength(3)
  })

  it("n'affiche pas de titre de groupe quand toutes les entrées sont dans le même groupe", () => {
    pageState.navigation = [
      item('catalogue', 'products.index'),
      item('suppliers', 'suppliers.index'),
    ]

    expect(mount(AppNav).findAll('p')).toHaveLength(0)
  })
})

describe('AppNav — réduit', () => {
  it('garde libellés et titres pour les lecteurs d’écran quand le menu est réduit', () => {
    pageState.url = '/fr'
    pageState.navigation = [item('dashboard', 'dashboard.show'), item('rfqs', 'rfqs.index')]

    const links = mount(AppNav, { props: { collapsed: true } }).findAll('a')

    expect(links[0].attributes('title')).toBe('Tableau de bord')
    expect(links[0].get('span').classes()).toContain('md:sr-only')
    expect(links[0].classes()).toContain('md:justify-center')
  })
})

describe('AppNav — navigation en cours', () => {
  beforeEach(() => {
    pageState.url = '/fr'
    pageState.component = 'dashboard/show'
    pageState.navigation = [item('dashboard', 'dashboard.show'), item('rfqs', 'rfqs.index')]
  })

  it('remplace l’icône du lien cliqué par un spinner', () => {
    navigationLoading.value = true
    navigationTarget.value = '/fr/rfqs?page=2'

    const links = mount(AppNav).findAll('a')
    const pending = links.filter((link) => link.find('[data-testid="nav-pending"]').exists())

    expect(pending.map((link) => link.text())).toEqual(['Mes demandes de devis'])
    expect(pending[0].attributes('aria-busy')).toBe('true')
  })

  it("n'affiche aucun spinner tant que le délai du loader n'est pas écoulé", () => {
    navigationLoading.value = false
    navigationTarget.value = '/fr/rfqs'

    expect(mount(AppNav).find('[data-testid="nav-pending"]').exists()).toBe(false)
  })
})
