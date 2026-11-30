import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const pageState: { url: string; component: string; platformRole: string } = {
  url: '/fr/admin.dashboard',
  component: 'admin/dashboard',
  platformRole: 'admin',
}

vi.mock('@inertiajs/vue3', () => ({
  usePage: () => ({
    url: pageState.url,
    component: pageState.component,
    props: {
      locale: 'fr',
      supportedLocales: ['fr', 'en'],
      translations: {
        'admin.nav.products': 'Produits',
        'admin.nav.categories': 'Catégories',
        'admin.nav.groups.catalogue': 'Catalogue',
      },
      user: { platformRole: pageState.platformRole },
    },
  }),
}))
vi.mock('~/client', () => ({
  urlFor: (name: string, params: { locale: string }) =>
    `/${params.locale}/${name.replace('.index', '')}`,
}))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    props: ['href'],
    template: '<a :href="href" :aria-current="$attrs[\'aria-current\']"><slot /></a>',
  },
}))

const { default: AdminSectionTabs } = await import('~/components/admin/admin_section_tabs.vue')

describe('AdminSectionTabs', () => {
  beforeEach(() => {
    pageState.url = '/fr/admin.categories'
    pageState.component = 'admin/categories/index'
    pageState.platformRole = 'admin'
  })

  it('affiche les sections de la rubrique courante, la section courante active', () => {
    const wrapper = mount(AdminSectionTabs)
    const links = wrapper.findAll('a')

    expect(wrapper.find('nav').attributes('aria-label')).toBe('Catalogue')
    expect(links.map((link) => link.attributes('href'))).toEqual([
      '/fr/admin.products',
      '/fr/admin.categories',
      '/fr/admin.attributes',
      '/fr/admin.certifications',
      '/fr/admin.marking_techniques',
    ])
    expect(links[1].attributes('aria-current')).toBe('page')
    expect(links[0].attributes('aria-current')).toBeUndefined()
  })

  it("n'affiche rien quand la rubrique n'a qu'une section permise", () => {
    pageState.url = '/fr/admin.products'
    pageState.component = 'admin/products/index'
    pageState.platformRole = 'support'

    expect(mount(AdminSectionTabs).find('nav').exists()).toBe(false)
  })

  it("n'affiche rien hors du back-office", () => {
    pageState.component = 'rfqs/index'

    expect(mount(AdminSectionTabs).find('nav').exists()).toBe(false)
  })
})
