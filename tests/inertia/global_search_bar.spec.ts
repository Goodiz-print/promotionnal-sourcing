import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createSSRApp, reactive } from 'vue'
import { renderToString } from 'vue/server-renderer'

const translations: Record<string, string> = {
  'common.search.label': 'Rechercher un produit',
  'common.search.placeholder': 'Produit, matière…',
  'common.search.open': 'Ouvrir la recherche',
  'common.search.close': 'Fermer la recherche',
  'common.search.clear': 'Effacer la recherche',
}

const get = vi.fn()
const page = reactive({
  component: 'dashboard/show',
  url: '/fr/dashboard',
  props: { locale: 'fr', supportedLocales: ['fr', 'en'], translations },
})

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  // `useForm` : la barre porte le formulaire d'envoi de la recherche par image.
  return { usePage: () => page, router: { get }, useForm: m.makeUseForm() }
})
vi.mock('~/client', () => ({
  urlFor: (name: string, params: { locale: string }) => `/${params.locale}/${name}`,
}))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}))

const { default: GlobalSearchBar } = await import('~/components/search/global_search_bar.vue')

const overlay = () => document.body.querySelector('[data-testid="search-overlay"]')

describe('GlobalSearchBar', () => {
  beforeEach(() => {
    get.mockClear()
    page.url = '/fr/dashboard'
    document.body.innerHTML = ''
    // Au focus, la barre charge ses suggestions : aucune ici, et pas d'appel réseau.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, json: async () => ({}) }))
    )
  })

  it('rend le champ en place et garde la recherche plein écran fermée', () => {
    const wrapper = mount(GlobalSearchBar, { attachTo: document.body })

    expect(wrapper.find('[data-testid="global-search"] input').exists()).toBe(true)
    expect(overlay()).toBeNull()
    wrapper.unmount()
  })

  it('ne rend aucun `<Teleport>` côté serveur (il casserait l’hydratation)', async () => {
    const html = await renderToString(createSSRApp(GlobalSearchBar))

    expect(html).toContain('data-testid="global-search"')
    expect(html).not.toContain('teleport')
  })

  it('la loupe ouvre la recherche plein écran, le bouton retour la referme', async () => {
    const wrapper = mount(GlobalSearchBar, { attachTo: document.body })
    const opener = wrapper.get('button[aria-label="Ouvrir la recherche"]')

    await opener.trigger('click')
    expect(overlay()?.getAttribute('role')).toBe('dialog')
    expect(opener.attributes('aria-expanded')).toBe('true')
    // Le champ du plein écran prend le focus à l'ouverture.
    expect(document.activeElement).toBe(overlay()?.querySelector('input'))

    overlay()?.querySelector<HTMLButtonElement>('button[aria-label="Fermer la recherche"]')?.click()
    await flushPromises()
    expect(overlay()).toBeNull()
    wrapper.unmount()
  })

  it('valider une recherche referme le plein écran', async () => {
    const wrapper = mount(GlobalSearchBar, { attachTo: document.body })
    await wrapper.get('button[aria-label="Ouvrir la recherche"]').trigger('click')

    overlay()?.querySelector('form')?.dispatchEvent(new Event('submit'))
    await flushPromises()

    expect(get).toHaveBeenCalledWith('/fr/products.index', {})
    expect(overlay()).toBeNull()
    wrapper.unmount()
  })

  it('un lien suivi dans le plein écran le referme', async () => {
    const wrapper = mount(GlobalSearchBar, { attachTo: document.body })
    await wrapper.get('button[aria-label="Ouvrir la recherche"]').trigger('click')

    const link = document.createElement('a')
    overlay()?.appendChild(link)
    link.click()
    await flushPromises()

    expect(overlay()).toBeNull()
    wrapper.unmount()
  })

  it('se referme quand la page change, pas quand seule la recherche change', async () => {
    const wrapper = mount(GlobalSearchBar, { attachTo: document.body })
    await wrapper.get('button[aria-label="Ouvrir la recherche"]').trigger('click')

    page.url = '/fr/dashboard?search=mug'
    await flushPromises()
    expect(overlay()).not.toBeNull()

    page.url = '/fr/products/mug-blanc'
    await flushPromises()
    expect(overlay()).toBeNull()
    wrapper.unmount()
  })
})
