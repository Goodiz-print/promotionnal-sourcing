import { describe, it, expect, beforeEach, vi } from 'vitest'
import { defineComponent, h, reactive } from 'vue'
import { mount } from '@vue/test-utils'
import type { SearchFilterChipType } from '#shared/types/search_interpretation'

const translations: Record<string, string> = {
  'common.search.chips.label': 'Filtres de la recherche',
  'common.search.chips.remove': 'Retirer le filtre « {label} »',
  'common.search.chips.priceFrom': 'Prix min. {amount} €',
  'common.search.chips.priceMax': 'Prix max. {amount} €',
  'common.search.chips.moqMax': 'Minimum de commande ≤ {amount}',
  'common.search.chips.leadTimeMax': 'Délai ≤ {amount} jours',
  'common.search.chips.category': 'Catégorie',
  'common.search.chips.attributeValue': 'Caractéristique',
  'common.search.chips.attributeFlag': 'Caractéristique',
  'common.search.chips.certification': 'Certification',
  'common.search.chips.eco': 'Éco-responsable',
  'common.search.chips.origin.france': 'Fabriqué en France',
  'common.search.chips.origin.europe': 'Fabriqué en Europe',
  'common.search.chips.origin.other': 'Fabriqué hors Europe',
}

const get = vi.fn()
const page = reactive({
  component: 'products/index',
  url: '/fr/products?search=mug&categoryId=3&priceMax=2&originZones=france&originZones=europe&page=2',
  props: {
    locale: 'fr',
    supportedLocales: ['fr', 'en'],
    translations,
    searchChips: [] as SearchFilterChipType[],
  },
})

vi.mock('@inertiajs/vue3', () => ({ usePage: () => page, router: { get } }))

const { default: SearchFilterChips } = await import('~/components/search/search_filter_chips.vue')
const { useSearchChips } = await import('~/composables/use_search_chips')

const chip = (
  kind: SearchFilterChipType['kind'],
  param: string,
  rest: Partial<SearchFilterChipType> = {}
): SearchFilterChipType => ({ kind, param, value: null, label: null, amount: null, ...rest })

const CHIPS: SearchFilterChipType[] = [
  chip('category', 'categoryId', { label: 'Mugs' }),
  chip('priceMax', 'priceMax', { amount: 2 }),
  chip('moqMax', 'moqMax', { amount: 50 }),
  chip('leadTimeMax', 'leadTimeMax', { amount: 14 }),
  chip('originZone', 'originZones', { value: 'europe' }),
  chip('attributeValue', 'attributeValueIds', { value: '10', label: 'Céramique' }),
  chip('certification', 'certificationIds', { value: '30' }),
  chip('eco', 'ecoOnly'),
]

describe('SearchFilterChips', () => {
  it('rend une pastille par filtre, libellée', () => {
    const wrapper = mount(SearchFilterChips, { props: { chips: CHIPS } })

    expect(wrapper.get('ul').attributes('aria-label')).toBe('Filtres de la recherche')
    expect(wrapper.findAll('li').map((item) => item.text())).toEqual([
      'Mugs',
      'Prix max. 2 €',
      'Minimum de commande ≤ 50',
      'Délai ≤ 14 jours',
      'Fabriqué en Europe',
      'Céramique',
      // Entité sans libellé (supprimée du référentiel) : nom générique du filtre.
      'Certification',
      'Éco-responsable',
    ])
    expect(wrapper.findAll('li').map((item) => item.attributes('data-chip'))).toContain('priceMax')
  })

  it('prix minimum et oui / non : libellé du référentiel, sinon nom générique', () => {
    const wrapper = mount(SearchFilterChips, {
      props: {
        chips: [
          chip('priceFrom', 'priceFrom', { amount: 1.5 }),
          chip('attributeFlag', 'attributeFlagIds', { value: '70', label: 'Rechargeable' }),
          chip('attributeFlag', 'attributeFlagIds', { value: '71' }),
        ],
      },
    })

    expect(wrapper.findAll('li').map((item) => item.text())).toEqual([
      'Prix min. 1.5 €',
      'Rechargeable',
      'Caractéristique',
    ])
  })

  it('le bouton de retrait nomme le filtre et émet la pastille', async () => {
    const wrapper = mount(SearchFilterChips, { props: { chips: CHIPS } })

    const button = wrapper.get('[data-chip="priceMax"] button')
    expect(button.attributes('aria-label')).toBe('Retirer le filtre « Prix max. 2 € »')
    await button.trigger('click')

    expect(wrapper.emitted('remove')).toEqual([[CHIPS[1]]])
  })

  it('aucune pastille : liste vide', () => {
    const wrapper = mount(SearchFilterChips, { props: { chips: [] } })
    expect(wrapper.findAll('li')).toHaveLength(0)
  })
})

describe('useSearchChips', () => {
  /** Composant hôte : expose ce que rend le composable. */
  function mountHost() {
    let exposed!: ReturnType<typeof useSearchChips>
    const Host = defineComponent({
      setup() {
        exposed = useSearchChips()
        return () => h('div')
      },
    })
    mount(Host)
    return exposed
  }

  beforeEach(() => {
    get.mockClear()
    page.component = 'products/index'
    page.props.searchChips = CHIPS
  })

  it('lit les pastilles des props du catalogue', () => {
    expect(mountHost().chips.value).toEqual(CHIPS)
  })

  it('hors catalogue, ou sans la prop : aucune pastille', () => {
    page.component = 'dashboard/show'
    expect(mountHost().chips.value).toEqual([])

    page.component = 'products/index'
    page.props.searchChips = undefined as unknown as SearchFilterChipType[]
    expect(mountHost().chips.value).toEqual([])
  })

  it('retirer une pastille visite l’URL sans ce filtre, sans quitter la page', () => {
    const { remove } = mountHost()

    remove(CHIPS[1])

    const [url, data, options] = get.mock.calls[0]
    expect(url).toBe('/fr/products?search=mug&categoryId=3&originZones=france&originZones=europe')
    expect(data).toEqual({})
    expect(options).toMatchObject({ preserveState: true, preserveScroll: true })
    expect(options.only).toEqual(expect.arrayContaining(['products', 'searchChips', 'filters']))
  })

  it('retirer une valeur d’un filtre multiple garde les autres', () => {
    const { remove } = mountHost()

    remove(CHIPS[4])

    expect(get.mock.calls[0][0]).toBe(
      '/fr/products?search=mug&categoryId=3&priceMax=2&originZones=france'
    )
  })

  it('retire une valeur d’une liste écrite avec des crochets (redirection, visite Inertia)', () => {
    const { remove } = mountHost()

    page.url = '/fr/products?search=mug&originZones%5B0%5D=france&originZones%5B1%5D=europe'
    remove(CHIPS[4])
    expect(get.mock.calls[0][0]).toBe('/fr/products?search=mug&originZones=france')

    page.url = '/fr/products?search=mug&attributeValueIds%5B%5D=10&priceMax=2'
    remove(CHIPS[5])
    expect(get.mock.calls[1][0]).toBe('/fr/products?search=mug&priceMax=2')
  })
})
