import { describe, it, expect, vi } from 'vitest'
import { reactive } from 'vue'
import { mount } from '@vue/test-utils'
import type { ProductType } from '#shared/types/product'
import type { SearchFallbackType } from '#shared/types/search_fallback'

const PLURAL = '{count, plural, one {# produit} other {# produits}}'
const translations: Record<string, string> = {
  'common.search.fallback.title': 'Aucun produit pour « {term} »',
  'common.search.fallback.hint': 'Élargissez votre recherche.',
  'common.search.fallback.relaxTitle': 'Élargir la recherche',
  'common.search.fallback.relax': `Sans « {label} » (${PLURAL})`,
  'common.search.fallback.relaxAll': `Sans aucun filtre (${PLURAL})`,
  'common.search.fallback.categoriesTitle': 'Catégories à explorer',
  'common.search.fallback.nearbyTitle': 'Produits proches',
  'common.search.fallback.nearbyHint': 'Ils s’en approchent.',
  'common.search.chips.priceMax': 'Prix max. {amount} €',
  'common.search.chips.eco': 'Éco-responsable',
}

const page = reactive({
  component: 'products/index',
  url: '/fr/products?search=mug&priceMax=1&ecoOnly=true&sort=newest&page=2',
  props: { locale: 'fr', supportedLocales: ['fr', 'en'], translations },
})

vi.mock('@inertiajs/vue3', () => ({ usePage: () => page, router: { get: vi.fn() } }))
vi.mock('~/client', () => ({
  urlFor: (name: string, params: { locale: string }) => `/${params.locale}/${name}`,
}))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: {
    props: ['href', 'route', 'params'],
    template: '<a :href="href ?? `${route}/${params.slug}`"><slot /></a>',
  },
}))

const { default: SearchEmptyState } = await import('~/components/catalogue/search_empty_state.vue')

const product = (id: number, slug: string): ProductType =>
  ({ id, slug, name: `Produit ${id}`, currency: 'EUR', priceMin: null, priceMax: null }) as never

const FALLBACK: SearchFallbackType = {
  relaxations: [
    {
      chip: { kind: 'priceMax', param: 'priceMax', value: null, label: null, amount: 1 },
      count: 14,
    },
    { chip: { kind: 'eco', param: 'ecoOnly', value: null, label: null, amount: null }, count: 1 },
    { chip: null, count: 30 },
  ],
  nearby: [product(1, 'mug-blanc'), product(2, 'mug-noir')],
  categories: [
    { id: 4, name: 'Mugs', count: 21 },
    { id: 9, name: 'Gourdes', count: 3 },
  ],
}

const ProductCard = { props: ['product'], template: '<article>{{ product.name }}</article>' }
const mountState = (fallback?: SearchFallbackType) =>
  mount(SearchEmptyState, {
    props: { term: 'mug', fallback },
    global: { stubs: { ProductCard } },
  })

const links = (wrapper: ReturnType<typeof mountState>, testId: string) =>
  wrapper
    .get(`[data-testid="${testId}"]`)
    .findAll('a')
    .map((link) => [link.text().replace(/\s+/g, ' '), link.attributes('href')])

describe('SearchEmptyState', () => {
  it('annonce la recherche sans résultat', () => {
    const wrapper = mountState(FALLBACK)
    expect(wrapper.text()).toContain('Aucun produit pour « mug »')
  })

  it('propose de relâcher chaque filtre, avec le nombre de produits obtenus', () => {
    const wrapper = mountState(FALLBACK)

    expect(links(wrapper, 'search-relaxations')).toEqual([
      ['Sans « Prix max. 1 € » (14 produits)', '/fr/products?search=mug&ecoOnly=true&sort=newest'],
      ['Sans « Éco-responsable » (1 produit)', '/fr/products?search=mug&priceMax=1&sort=newest'],
      ['Sans aucun filtre (30 produits)', '/fr/products?search=mug&sort=newest'],
    ])
  })

  it('suggère des catégories où le terme trouve des produits', () => {
    const wrapper = mountState(FALLBACK)

    expect(links(wrapper, 'search-suggested-categories')).toEqual([
      ['Mugs 21', '/fr/products.index?search=mug&categoryId=4'],
      ['Gourdes 3', '/fr/products.index?search=mug&categoryId=9'],
    ])
  })

  it('montre les produits proches, liés à leur fiche', () => {
    const wrapper = mountState(FALLBACK)

    const nearby = wrapper.get('[data-testid="nearby-products"]')
    expect(nearby.get('h2').text()).toBe('Produits proches')
    expect(nearby.findAll('a').map((link) => [link.text(), link.attributes('href')])).toEqual([
      ['Produit 1', 'products.show/mug-blanc'],
      ['Produit 2', 'products.show/mug-noir'],
    ])
  })

  it('sans piste : seul le message reste', () => {
    const none = { relaxations: [], nearby: [], categories: [] }
    const scenarios = [mountState(), mountState(none)]

    scenarios.forEach((wrapper) => {
      expect(wrapper.text()).toContain('Aucun produit pour « mug »')
      expect(wrapper.find('[data-testid="search-relaxations"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="search-suggested-categories"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="nearby-products"]').exists()).toBe(false)
    })
  })
})
