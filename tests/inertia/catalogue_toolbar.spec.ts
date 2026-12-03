import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'

const translations: Record<string, string> = {
  'products.index.resultsCount':
    '{count, plural, =0 {Aucun produit} one {# produit} other {# produits}}',
  'products.index.sort.label': 'Trier par',
  'products.index.sort.relevance': 'Pertinence',
  'products.index.sort.price_asc': 'Prix croissant',
  'products.index.sort.newest': 'Nouveautés',
  'products.index.sort.moq_asc': 'Quantité minimum',
  'products.index.filtersButton': '{count, plural, =0 {Filtres} other {Filtres (#)}}',
  'products.index.filtersTitle': 'Filtres',
  'products.index.closeFilters': 'Fermer les filtres',
  'products.index.marking.title': 'Techniques de marquage',
}

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => m.inertiaPage(translations) }
})

const { default: CatalogueToolbar } = await import('~/components/catalogue/catalogue_toolbar.vue')
const { default: BaseDrawer } = await import('~/components/base/base_drawer.vue')
const { default: MarkingFacet } = await import('~/components/catalogue/marking_facet.vue')

describe('CatalogueToolbar', () => {
  it('annonce le nombre de résultats et propose les quatre tris', () => {
    const wrapper = mount(CatalogueToolbar, {
      props: { total: 12, sort: 'price_asc', activeFilters: 0 },
    })

    const count = wrapper.get('[data-testid="catalogue-count"]')
    expect(count.text()).toBe('12 produits')
    expect(count.attributes('aria-live')).toBe('polite')

    const select = wrapper.get('select')
    expect(select.attributes('aria-label')).toBe('Trier par')
    expect((select.element as HTMLSelectElement).value).toBe('price_asc')
    expect(wrapper.findAll('option').map((option) => option.text())).toEqual([
      'Pertinence',
      'Prix croissant',
      'Nouveautés',
      'Quantité minimum',
    ])
  })

  it('remonte le tri choisi', async () => {
    const wrapper = mount(CatalogueToolbar, {
      props: { total: 3, sort: 'relevance', activeFilters: 0 },
    })

    await wrapper.get('select').setValue('newest')

    expect(wrapper.emitted('sort')).toEqual([['newest']])
  })

  it('le bouton « Filtres » affiche le nombre de filtres posés et ouvre le tiroir', async () => {
    const wrapper = mount(CatalogueToolbar, {
      props: { total: 3, sort: 'relevance', activeFilters: 2 },
    })
    const button = wrapper.get('[data-testid="catalogue-open-filters"]')

    expect(button.text()).toBe('Filtres (2)')
    await button.trigger('click')
    expect(wrapper.emitted('openFilters')).toHaveLength(1)

    await wrapper.setProps({ activeFilters: 0 })
    expect(button.text()).toBe('Filtres')
  })
})

describe('BaseDrawer', () => {
  const props = { title: 'Filtres', closeLabel: 'Fermer les filtres' }

  it('fermé : contenu rendu mais hors écran, sans rôle de dialogue', () => {
    const wrapper = mount(BaseDrawer, {
      props: { ...props, open: false },
      slots: { default: '<p id="content">Contenu</p>' },
    })

    const panel = wrapper.get('#content').element.parentElement!
    expect(panel.getAttribute('role')).toBeNull()
    expect(panel.className).toContain('invisible')
    expect(wrapper.find('[aria-hidden="true"].fixed').exists()).toBe(false)
  })

  it('ouvert : dialogue nommé ; voile, bouton et Échap demandent la fermeture', async () => {
    const wrapper = mount(BaseDrawer, {
      props: { ...props, open: true },
      slots: { default: '<p id="content">Contenu</p>' },
    })

    const panel = wrapper.get('[role="dialog"]')
    expect(panel.attributes('aria-label')).toBe('Filtres')
    expect(panel.classes()).not.toContain('invisible')

    await wrapper.get('[aria-hidden="true"].fixed').trigger('click')
    await wrapper.get('button[aria-label="Fermer les filtres"]').trigger('click')
    await panel.trigger('keydown', { key: 'Escape' })
    expect(wrapper.emitted('close')).toHaveLength(3)
  })
})

describe('MarkingFacet', () => {
  const technique = (id: number, name: string | null, count: number | null) => ({
    id,
    slug: `technique-${id}`,
    name,
    family: 'print',
    count,
  })

  it('masque les techniques sans produit, sauf celles déjà cochées', () => {
    const wrapper = mount(MarkingFacet, {
      props: {
        facet: {
          techniques: [
            technique(1, 'Sérigraphie', 4),
            technique(2, 'Broderie', 0),
            technique(3, null, 0),
          ],
          hasCounts: true,
        },
        selectedIds: [3],
      },
    })

    expect(wrapper.find('#marking-1').exists()).toBe(true)
    expect(wrapper.find('#marking-2').exists()).toBe(false)
    expect(wrapper.find('#marking-3').exists()).toBe(true)
    expect(wrapper.text()).toContain('technique-3')
  })

  it('sans compteur, affiche tout et remonte la coche', async () => {
    const wrapper = mount(MarkingFacet, {
      props: {
        facet: { techniques: [technique(1, 'Sérigraphie', null)], hasCounts: false },
        selectedIds: [],
      },
    })

    await wrapper.get('#marking-1').setValue(true)

    expect(wrapper.emitted('toggle')).toEqual([[1, true]])
  })

  it("ne rend rien quand aucune technique n'est proposée", () => {
    const wrapper = mount(MarkingFacet, {
      props: { facet: { techniques: [], hasCounts: true }, selectedIds: [] },
    })

    expect(wrapper.find('fieldset').exists()).toBe(false)
  })
})
