import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import type { SearchPreviewType } from '#shared/types/search'
import {
  RECENT_SEARCHES_STORAGE_KEY,
  type SearchSuggestionsType,
} from '#shared/types/search_suggestion'

const translations: Record<string, string> = {
  'common.search.label': 'Rechercher un produit',
  'common.search.placeholder': 'Produit, matière…',
  'common.search.submit': 'Rechercher',
  'common.search.clear': 'Effacer la recherche',
  'common.search.loading': 'Recherche en cours…',
  'common.search.unavailable': 'La recherche est momentanément indisponible.',
  'common.search.empty': 'Aucun produit pour « {term} ».',
  'common.search.count': '{count, plural, =0 {Aucun produit} one {# produit} other {# produits}}',
  'common.search.suggestions': 'Produits suggérés',
  'common.search.seeAll': 'Voir tous les résultats ({count})',
  'common.search.history.label': 'Suggestions de recherche',
  'common.search.history.recent': 'Recherches récentes',
  'common.search.history.popular': 'Recherches populaires',
  'common.search.history.clearRecent': 'Effacer',
}

const get = vi.fn()
const page = reactive({
  component: 'dashboard/show',
  url: '/fr/dashboard',
  props: {
    locale: 'fr',
    supportedLocales: ['fr', 'en'],
    translations,
    user: undefined as { id: number } | undefined,
    searchInterpretation: false,
  },
})

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  // `useForm` : la barre porte le formulaire d'envoi de la recherche par image.
  return { usePage: () => page, router: { get }, useForm: m.makeUseForm() }
})
vi.mock('~/client', () => ({
  urlFor: (name: string, params: { locale: string; slug?: string }) =>
    `/${params.locale}/${name}${params.slug ? `/${params.slug}` : ''}`,
}))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { props: ['href'], template: '<a :href="href"><slot /></a>' },
}))

const { default: SearchBox } = await import('~/components/search/search_box.vue')
const { SEARCH_DEBOUNCE_MS } = await import('~/composables/use_global_search')

const PREVIEW: SearchPreviewType = {
  products: [
    {
      id: 1,
      slug: 'mug-blanc',
      name: 'Mug blanc',
      imageUrl: null,
      priceMin: '1.20',
      currency: 'EUR',
    },
    { id: 2, slug: 'mug-noir', name: null, imageUrl: '/mug.jpg', priceMin: null, currency: 'EUR' },
  ],
  total: 12,
  unavailable: false,
}

const NO_SUGGESTIONS: SearchSuggestionsType = { authenticated: false, recent: [], popular: [] }

/** Le serveur répond l'aperçu, et les suggestions de la barre vide (aucune par défaut). */
function respondWith(preview: SearchPreviewType, ok = true, suggestions = NO_SUGGESTIONS) {
  const fetchMock = vi.fn(async (url: string) => ({
    ok,
    json: async () => (url.includes('search.suggestions') ? suggestions : preview),
  }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/** URL des appels à l'aperçu (le chargement des suggestions, au focus, n'en fait pas partie). */
const previewCalls = (fetchMock: ReturnType<typeof respondWith>) =>
  fetchMock.mock.calls.map(([url]) => url).filter((url) => url.includes('search.preview'))

/** Monte le champ dans le document (le focus pilote l'ouverture de l'aperçu). */
function mountBox(props: Record<string, unknown> = {}) {
  return mount(SearchBox, { props, attachTo: document.body })
}

async function type(wrapper: ReturnType<typeof mountBox>, value: string) {
  const input = wrapper.get('input')
  await input.trigger('focusin')
  await input.setValue(value)
  await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS)
  await flushPromises()
  return input
}

describe('SearchBox', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    get.mockClear()
    page.component = 'dashboard/show'
    page.url = '/fr/dashboard'
    page.props.user = undefined
    page.props.searchInterpretation = false
    window.localStorage.clear()
    respondWith(PREVIEW)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  describe('hors catalogue', () => {
    it("affiche l'aperçu des produits après la pause de frappe", async () => {
      const fetchMock = respondWith(PREVIEW)
      const wrapper = mountBox()

      const input = await type(wrapper, 'mug')

      expect(previewCalls(fetchMock)).toEqual(['/fr/search.preview?q=mug'])
      expect(input.attributes('aria-expanded')).toBe('true')
      const options = wrapper.findAll('[role="option"]')
      expect(options.map((option) => option.text())).toEqual(['Mug blanc1.20 EUR', 'mug-noir'])
      expect(wrapper.get('[role="status"]').text()).toBe('12 produits')
      expect(wrapper.get('[data-testid="search-preview-all"]').attributes('href')).toBe(
        '/fr/products.index?search=mug'
      )
      wrapper.unmount()
    })

    it('ne cherche pas en dessous de deux caractères', async () => {
      const fetchMock = respondWith(PREVIEW)
      const wrapper = mountBox()

      const input = await type(wrapper, 'm')

      expect(previewCalls(fetchMock)).toHaveLength(0)
      expect(input.attributes('aria-expanded')).toBe('false')
      wrapper.unmount()
    })

    it('annonce une recherche sans résultat', async () => {
      respondWith({ products: [], total: 0, unavailable: false })
      const wrapper = mountBox()

      await type(wrapper, 'zzz')

      expect(wrapper.get('[role="status"]').text()).toBe('Aucun produit pour « zzz ».')
      expect(wrapper.find('[data-testid="search-preview-all"]').exists()).toBe(false)
      wrapper.unmount()
    })

    it('annonce une recherche indisponible quand le serveur répond en erreur', async () => {
      respondWith(PREVIEW, false)
      const wrapper = mountBox()

      await type(wrapper, 'mug')

      expect(wrapper.get('[role="status"]').text()).toBe(
        'La recherche est momentanément indisponible.'
      )
      wrapper.unmount()
    })

    it('Entrée ouvre le catalogue avec le terme nettoyé', async () => {
      respondWith(PREVIEW)
      const wrapper = mountBox()

      await type(wrapper, '  mug   blanc ')
      await wrapper.get('form').trigger('submit')

      expect(get).toHaveBeenCalledWith('/fr/products.index', { search: 'mug blanc' })
      expect(wrapper.emitted('submitted')).toHaveLength(1)
      expect(wrapper.find('[data-testid="search-preview"]').exists()).toBe(false)
      wrapper.unmount()
    })

    it('les flèches surlignent un produit, Entrée ouvre sa fiche', async () => {
      respondWith(PREVIEW)
      const wrapper = mountBox()

      const input = await type(wrapper, 'mug')
      await input.trigger('keydown', { key: 'ArrowDown' })
      await input.trigger('keydown', { key: 'ArrowDown' })

      const options = wrapper.findAll('[role="option"]')
      expect(options[1].attributes('aria-selected')).toBe('true')
      expect(input.attributes('aria-activedescendant')).toBe(options[1].attributes('id'))

      await wrapper.get('form').trigger('submit')
      expect(get).toHaveBeenCalledWith('/fr/products.show/mug-noir')
      wrapper.unmount()
    })

    it("Échap referme l'aperçu, puis prévient le parent", async () => {
      respondWith(PREVIEW)
      const wrapper = mountBox()

      const input = await type(wrapper, 'mug')
      await input.trigger('keydown', { key: 'Escape' })
      expect(wrapper.find('[data-testid="search-preview"]').exists()).toBe(false)
      expect(wrapper.emitted('dismiss')).toBeUndefined()

      await input.trigger('keydown', { key: 'Escape' })
      expect(wrapper.emitted('dismiss')).toHaveLength(1)
      wrapper.unmount()
    })

    it('le bouton d’effacement vide le champ et referme l’aperçu', async () => {
      respondWith(PREVIEW)
      const wrapper = mountBox()

      const input = await type(wrapper, 'mug')
      await wrapper.get('button[aria-label="Effacer la recherche"]').trigger('click')

      expect((input.element as HTMLInputElement).value).toBe('')
      expect(wrapper.find('[data-testid="search-preview"]').exists()).toBe(false)
      wrapper.unmount()
    })
  })

  describe('sur le catalogue', () => {
    beforeEach(() => {
      page.component = 'products/index'
      page.url = '/fr/products?categoryId=3&sort=price_asc&page=4&search=stylo'
    })

    it("reprend le terme de l'URL", () => {
      const wrapper = mountBox()

      expect((wrapper.get('input').element as HTMLInputElement).value).toBe('stylo')
      wrapper.unmount()
    })

    it('met la grille à jour pendant la frappe, filtres et tri conservés', async () => {
      const fetchMock = respondWith(PREVIEW)
      const wrapper = mountBox()

      await type(wrapper, 'mug')

      expect(previewCalls(fetchMock)).toHaveLength(0)
      expect(get).toHaveBeenCalledTimes(1)
      const [url, data, options] = get.mock.calls[0]
      expect(url).toBe('/fr/products?categoryId=3&sort=price_asc&search=mug')
      expect(data).toEqual({})
      expect(options).toMatchObject({ preserveState: true, preserveScroll: true, replace: true })
      expect(options.only).toContain('products')
      expect(wrapper.find('[data-testid="search-preview"]').exists()).toBe(false)
      wrapper.unmount()
    })

    it('un champ vidé retire le terme, un seul caractère ne relance rien', async () => {
      const wrapper = mountBox()

      await type(wrapper, 'm')
      expect(get).not.toHaveBeenCalled()

      await type(wrapper, '')
      expect(get.mock.calls[0][0]).toBe('/fr/products?categoryId=3&sort=price_asc')
      wrapper.unmount()
    })

    it('en plein écran (grille masquée), montre l’aperçu ; la validation met la grille à jour', async () => {
      const fetchMock = respondWith(PREVIEW)
      const wrapper = mountBox({ variant: 'overlay' })

      await type(wrapper, 'mug')
      expect(previewCalls(fetchMock)).toHaveLength(1)
      expect(get).not.toHaveBeenCalled()
      expect(wrapper.findAll('[role="option"]')).toHaveLength(2)
      // « Voir tous les résultats » conserve les filtres et le tri du catalogue.
      expect(wrapper.get('[data-testid="search-preview-all"]').attributes('href')).toBe(
        '/fr/products?categoryId=3&sort=price_asc&search=mug'
      )

      await wrapper.get('form').trigger('submit')
      expect(get.mock.calls[0][0]).toBe('/fr/products?categoryId=3&sort=price_asc&search=mug')
      wrapper.unmount()
    })

    it("suit l'URL quand la navigation change le terme (retour arrière)", async () => {
      const wrapper = mountBox()

      page.url = '/fr/products?search=carnet'
      await flushPromises()

      expect((wrapper.get('input').element as HTMLInputElement).value).toBe('carnet')
      wrapper.unmount()
    })
  })

  describe('barre vide : recherches récentes et populaires', () => {
    const SUGGESTIONS: SearchSuggestionsType = {
      authenticated: false,
      recent: [],
      popular: ['gourde inox', 'tote bag'],
    }

    async function focus(wrapper: ReturnType<typeof mountBox>) {
      const input = wrapper.get('input')
      await input.trigger('focusin')
      await flushPromises()
      return input
    }

    const optionTexts = (wrapper: ReturnType<typeof mountBox>) =>
      wrapper.findAll('[role="option"]').map((option) => option.text())

    it('anonyme : récentes du navigateur, puis populaires du serveur', async () => {
      window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(['mug bleu']))
      const fetchMock = respondWith(PREVIEW, true, SUGGESTIONS)
      const wrapper = mountBox()

      const input = await focus(wrapper)

      expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/fr/search.suggestions'])
      expect(optionTexts(wrapper)).toEqual(['mug bleu', 'gourde inox', 'tote bag'])
      expect(input.attributes('aria-expanded')).toBe('true')
      expect(wrapper.get('[data-testid="search-suggestions-recent"]').text()).toContain(
        'Recherches récentes'
      )
      // Un second focus ne recharge rien.
      await focus(wrapper)
      expect(fetchMock).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('connecté : récentes du journal, non effaçables depuis la barre', async () => {
      page.props.user = { id: 7 }
      window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(['terme local']))
      respondWith(PREVIEW, true, { authenticated: true, recent: ['carnet a5'], popular: ['mug'] })
      const wrapper = mountBox()

      await focus(wrapper)

      expect(optionTexts(wrapper)).toEqual(['carnet a5', 'mug'])
      expect(wrapper.text()).not.toContain('Effacer')
      wrapper.unmount()
    })

    it('rien à proposer : la barre reste fermée, même si le serveur échoue', async () => {
      respondWith(PREVIEW, false)
      const wrapper = mountBox()

      const input = await focus(wrapper)

      expect(wrapper.find('[data-testid="search-suggestions"]').exists()).toBe(false)
      expect(input.attributes('aria-expanded')).toBe('false')
      wrapper.unmount()
    })

    it('choisir une suggestion lance la recherche et la mémorise', async () => {
      respondWith(PREVIEW, true, SUGGESTIONS)
      const wrapper = mountBox()

      await focus(wrapper)
      await wrapper.findAll('[role="option"]')[1].trigger('click')

      expect(get).toHaveBeenCalledWith('/fr/products.index', { search: 'tote bag' })
      expect(wrapper.emitted('submitted')).toHaveLength(1)
      expect(JSON.parse(window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY)!)).toEqual([
        'tote bag',
      ])
      wrapper.unmount()
    })

    it('les flèches surlignent une suggestion, Entrée la cherche', async () => {
      respondWith(PREVIEW, true, SUGGESTIONS)
      const wrapper = mountBox()

      const input = await focus(wrapper)
      await input.trigger('keydown', { key: 'ArrowUp' })

      const options = wrapper.findAll('[role="option"]')
      expect(options[1].attributes('aria-selected')).toBe('true')
      expect(input.attributes('aria-activedescendant')).toBe(options[1].attributes('id'))

      await wrapper.get('form').trigger('submit')
      expect(get).toHaveBeenCalledWith('/fr/products.index', { search: 'tote bag' })
      wrapper.unmount()
    })

    it('« Effacer » vide les recherches récentes du navigateur', async () => {
      window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(['mug bleu']))
      respondWith(PREVIEW, true, SUGGESTIONS)
      const wrapper = mountBox()

      await focus(wrapper)
      await wrapper.get('[data-testid="search-suggestions-recent"] button').trigger('click')

      expect(window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY)).toBeNull()
      expect(optionTexts(wrapper)).toEqual(['gourde inox', 'tote bag'])
      wrapper.unmount()
    })

    it('dès qu’un terme est saisi, les suggestions laissent place à l’aperçu', async () => {
      respondWith(PREVIEW, true, SUGGESTIONS)
      const wrapper = mountBox()

      await focus(wrapper)
      await type(wrapper, 'mug')

      expect(wrapper.find('[data-testid="search-suggestions"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="search-preview"]').exists()).toBe(true)
      wrapper.unmount()
    })

    it('une recherche validée rejoint les récentes d’un anonyme', async () => {
      window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(['mug bleu']))
      const wrapper = mountBox()

      await type(wrapper, 'stylo bille')
      await wrapper.get('form').trigger('submit')

      expect(JSON.parse(window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY)!)).toEqual([
        'stylo bille',
        'mug bleu',
      ])
      wrapper.unmount()
    })

    it('connecté : rien n’est écrit dans le navigateur', async () => {
      page.props.user = { id: 7 }
      const wrapper = mountBox()

      await type(wrapper, 'stylo bille')
      await wrapper.get('form').trigger('submit')

      expect(window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY)).toBeNull()
      wrapper.unmount()
    })
  })

  describe('interprétation de la phrase à la validation', () => {
    const PHRASE = 'mug céramique moins de 2 €'

    it('hors catalogue : une phrase validée demande l’interprétation', async () => {
      page.props.searchInterpretation = true
      const wrapper = mountBox()

      await type(wrapper, PHRASE)
      await wrapper.get('form').trigger('submit')

      expect(get).toHaveBeenCalledWith('/fr/products.index', { search: PHRASE, interpret: '1' })
      wrapper.unmount()
    })

    it('sur le catalogue : jamais pendant la frappe, seulement à la validation', async () => {
      page.props.searchInterpretation = true
      page.component = 'products/index'
      page.url = '/fr/products?sort=newest'
      const wrapper = mountBox()

      await type(wrapper, PHRASE)
      expect(get).toHaveBeenCalledTimes(1)
      expect(get.mock.calls[0][0]).not.toContain('interpret')

      await wrapper.get('form').trigger('submit')
      expect(get.mock.calls[1][0]).toBe(
        '/fr/products?sort=newest&search=mug+c%C3%A9ramique+moins+de+2+%E2%82%AC&interpret=1'
      )
      wrapper.unmount()
    })

    it('moins de trois mots : recherche simple', async () => {
      page.props.searchInterpretation = true
      const wrapper = mountBox()

      await type(wrapper, 'mug céramique')
      await wrapper.get('form').trigger('submit')

      expect(get).toHaveBeenCalledWith('/fr/products.index', { search: 'mug céramique' })
      wrapper.unmount()
    })

    it('fonction inactive : recherche simple, même pour une phrase', async () => {
      const wrapper = mountBox()

      await type(wrapper, PHRASE)
      await wrapper.get('form').trigger('submit')

      expect(get).toHaveBeenCalledWith('/fr/products.index', { search: PHRASE })
      wrapper.unmount()
    })

    it('connecté : la phrase interprétée n’est pas mémorisée ici (le journal gardera le terme résiduel)', async () => {
      page.props.searchInterpretation = true
      page.props.user = { id: 7 }
      // Le journal du compte ne contient que le terme résiduel.
      respondWith(PREVIEW, true, { authenticated: true, recent: ['mug céramique'], popular: [] })
      const wrapper = mountBox()

      await type(wrapper, PHRASE)
      await wrapper.get('form').trigger('submit')
      await wrapper.get('button[aria-label="Effacer la recherche"]').trigger('click')
      await wrapper.get('input').trigger('focusin')
      await flushPromises()

      // Une seule entrée, pas la phrase et son terme résiduel côte à côte.
      expect(wrapper.findAll('[role="option"]').map((option) => option.text())).toEqual([
        'mug céramique',
      ])
      wrapper.unmount()
    })

    it('anonyme : la phrase interprétée reste mémorisée par le navigateur', async () => {
      page.props.searchInterpretation = true
      const wrapper = mountBox()

      await type(wrapper, PHRASE)
      await wrapper.get('form').trigger('submit')

      expect(JSON.parse(window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY)!)).toEqual([
        PHRASE,
      ])
      wrapper.unmount()
    })
  })
})
