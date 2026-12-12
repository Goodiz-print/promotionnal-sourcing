import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import {
  catalogueTranslations,
  makeCategory,
  makeFacet,
  makeFacetValue,
} from './support/catalogue_fixtures'

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => m.inertiaPage(catalogueTranslations) }
})

const { default: BaseRadio } = await import('~/components/base/base_radio.vue')
const { default: CategoryTree } = await import('~/components/catalogue/category_tree.vue')
const { default: ColorSwatches } = await import('~/components/catalogue/color_swatches.vue')
const { default: ThresholdFacet } = await import('~/components/catalogue/threshold_facet.vue')
const { default: RangeInputs } = await import('~/components/catalogue/range_inputs.vue')
const { default: MoreFilters } = await import('~/components/catalogue/more_filters.vue')
const { default: FacetGroup } = await import('~/components/catalogue/facet_group.vue')
const { default: NumericFacetGroup } =
  await import('~/components/catalogue/numeric_facet_group.vue')
const { default: CertificationFacet } =
  await import('~/components/catalogue/certification_facet.vue')

const texts = (wrappers: { text(): string }[]) => wrappers.map((wrapper) => wrapper.text())

/** Replié par `v-show` : présent dans le DOM, masqué par `display: none`. */
const isHidden = (wrapper: { attributes(name: string): string | undefined }) =>
  (wrapper.attributes('style') ?? '').includes('display: none')

/** Frappe dans un champ, sans le valider (`setValue` déclenche aussi `change`). */
async function type(
  wrapper: { element: Element; trigger(name: string): Promise<void> },
  value: string
) {
  ;(wrapper.element as HTMLInputElement).value = value
  await wrapper.trigger('input')
}

describe('BaseRadio', () => {
  it('rend un radio nommé, coché ou non, et remonte le choix', async () => {
    const wrapper = mount(BaseRadio, {
      props: { id: 'moq-25', name: 'moq', checked: false, label: '≤ 25' },
    })

    const input = wrapper.get<HTMLInputElement>('input[type="radio"]')
    expect(input.attributes('name')).toBe('moq')
    expect(input.element.checked).toBe(false)
    expect(wrapper.get('label').attributes('for')).toBe('moq-25')
    expect(wrapper.text()).toBe('≤ 25')

    await input.setValue(true)
    expect(wrapper.emitted('select')).toHaveLength(1)
  })

  it('accepte un libellé riche par le slot et l’état désactivé', () => {
    const wrapper = mount(BaseRadio, {
      props: { id: 'r', name: 'g', checked: true, disabled: true },
      slots: { default: '<strong>Riche</strong>' },
    })

    expect(wrapper.get('strong').text()).toBe('Riche')
    expect(wrapper.get<HTMLInputElement>('input').element.checked).toBe(true)
    expect(wrapper.get('input').attributes('disabled')).toBeDefined()
  })
})

describe('CategoryTree', () => {
  const categories = [
    makeCategory(1, 'Écriture'),
    makeCategory(2, 'Stylos', 1),
    makeCategory(3, 'Crayons', 1),
    makeCategory(4, 'Textile'),
    makeCategory(5, 'T-shirts', 4),
  ]

  it('sans sélection : « Toutes les catégories » choisie, premier niveau seul', () => {
    const wrapper = mount(CategoryTree, { props: { categories, selectedId: null } })

    const buttons = wrapper.findAll('button[aria-pressed]')
    expect(texts(buttons)).toEqual(['Toutes les catégories', 'Écriture', 'Textile'])
    expect(buttons[0].attributes('aria-pressed')).toBe('true')
    expect(buttons[1].attributes('aria-pressed')).toBe('false')
  })

  it('une catégorie choisie déplie ses sous-catégories, et elles seules', () => {
    const wrapper = mount(CategoryTree, { props: { categories, selectedId: 1 } })

    expect(texts(wrapper.findAll('button[aria-pressed]'))).toEqual([
      'Toutes les catégories',
      'Écriture',
      'Stylos',
      'Crayons',
      'Textile',
    ])
    expect(wrapper.get('ul ul').attributes('aria-label')).toBe('Écriture')
  })

  it('une sous-catégorie choisie garde son parent déplié', () => {
    const wrapper = mount(CategoryTree, { props: { categories, selectedId: 2 } })

    const pressed = wrapper.findAll('button[aria-pressed="true"]').map((button) => button.text())
    expect(pressed).toEqual(['Stylos'])
    expect(wrapper.text()).toContain('Crayons')
    expect(wrapper.text()).not.toContain('T-shirts')
  })

  it('remonte la catégorie cliquée, ou `null` pour toutes', async () => {
    const wrapper = mount(CategoryTree, { props: { categories, selectedId: 1 } })
    const button = (label: string) =>
      wrapper.findAll('button[aria-pressed]').find((candidate) => candidate.text() === label)!

    await button('Stylos').trigger('click')
    await button('Textile').trigger('click')
    await button('Toutes les catégories').trigger('click')

    expect(wrapper.emitted('select')).toEqual([[2], [4], [null]])
  })

  it('avec compteurs : les affiche et masque les catégories vides', () => {
    const wrapper = mount(CategoryTree, {
      props: {
        categories,
        selectedId: 1,
        counts: { counts: { 1: 7, 2: 7 }, hasCounts: true },
      },
    })

    expect(texts(wrapper.findAll('button[aria-pressed]'))).toEqual([
      'Toutes les catégories',
      'Écriture7',
      'Stylos7',
    ])
  })
})

describe('ColorSwatches', () => {
  const families = makeFacet({
    slug: 'color',
    name: 'Couleur',
    values: [
      makeFacetValue(10, 'Bleu', { hex: '#1F5FBF', count: 3 }),
      makeFacetValue(11, 'Rouge', { hex: '#D62828', count: 0 }),
      makeFacetValue(12, 'Multicolore', { count: 2 }),
    ],
  })
  const shades = makeFacet({
    slug: 'color-shade',
    attributeId: 2,
    values: [
      makeFacetValue(20, 'Bleu marine', { hex: '#0B1F4B', parentValueId: 10, count: 1 }),
      makeFacetValue(21, 'Bordeaux', { hex: '#6D071A', parentValueId: 11, count: 0 }),
    ],
  })

  it('rend une pastille cochable par famille, nommée et colorée', () => {
    const wrapper = mount(ColorSwatches, {
      props: { families, shades, selectedIds: [10], hasCounts: false },
    })

    const inputs = wrapper.findAll<HTMLInputElement>('[data-testid="color-families"] input')
    expect(inputs.map((input) => input.attributes('aria-label'))).toEqual([
      'Bleu',
      'Rouge',
      'Multicolore',
    ])
    expect(inputs.map((input) => input.element.checked)).toEqual([true, false, false])
    expect(wrapper.get('label[for="attr-10"] span').attributes('style')).toContain(
      'background-color'
    )
    // Sans code couleur : le nom s'affiche en clair.
    expect(wrapper.get('label[for="attr-12"]').text()).toBe('Multicolore')
    expect(wrapper.get('fieldset').attributes('aria-label')).toBe('Couleur')
  })

  it('« plus de couleurs » déplie les nuances, « moins de couleurs » les replie', async () => {
    const wrapper = mount(ColorSwatches, {
      props: { families, shades, selectedIds: [], hasCounts: false },
    })
    const toggle = wrapper.get('button[aria-expanded]:not([aria-controls])')
    const shadeGroup = wrapper.get('[data-testid="color-shades"]')

    expect(toggle.text()).toBe('Plus de couleurs')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(isHidden(shadeGroup)).toBe(true)

    await toggle.trigger('click')
    expect(toggle.text()).toBe('Moins de couleurs')
    expect(isHidden(shadeGroup)).toBe(false)
    expect(shadeGroup.attributes('aria-label')).toBe('Nuances')
    expect(shadeGroup.findAll('input')).toHaveLength(2)

    await toggle.trigger('click')
    expect(isHidden(shadeGroup)).toBe(true)
  })

  it('une nuance cochée ouvre les nuances d’emblée', () => {
    const wrapper = mount(ColorSwatches, {
      props: { families, shades, selectedIds: [20], hasCounts: false },
    })

    expect(isHidden(wrapper.get('[data-testid="color-shades"]'))).toBe(false)
    expect(wrapper.get<HTMLInputElement>('#attr-20').element.checked).toBe(true)
  })

  it('remonte la couleur cochée ou décochée', async () => {
    const wrapper = mount(ColorSwatches, {
      props: { families, shades, selectedIds: [10], hasCounts: false },
    })

    await wrapper.get('#attr-11').setValue(true)
    await wrapper.get('#attr-10').setValue(false)
    await wrapper.get('#attr-20').setValue(true)

    expect(wrapper.emitted('toggle')).toEqual([
      [11, true],
      [10, false],
      [20, true],
    ])
  })

  it('avec compteurs : masque les couleurs sans produit, sauf cochées, et les compte en infobulle', () => {
    const wrapper = mount(ColorSwatches, {
      props: { families, shades, selectedIds: [21], hasCounts: true },
    })

    expect(wrapper.find('#attr-11').exists()).toBe(false)
    expect(wrapper.find('#attr-21').exists()).toBe(true)
    expect(wrapper.get('label[for="attr-10"]').attributes('title')).toBe('Bleu (3)')
  })

  it('sans nuance : pas de bouton ; sans aucune couleur : rien', () => {
    const onlyFamilies = mount(ColorSwatches, {
      props: { families, selectedIds: [], hasCounts: false },
    })
    expect(onlyFamilies.find('button[aria-expanded]:not([aria-controls])').exists()).toBe(false)
    expect(onlyFamilies.find('[data-testid="color-shades"]').exists()).toBe(false)

    const empty = mount(ColorSwatches, { props: { selectedIds: [], hasCounts: false } })
    expect(empty.find('fieldset').exists()).toBe(false)
  })
})

describe('ThresholdFacet', () => {
  const props = {
    title: 'Quantité minimum',
    anyLabel: 'Toutes les quantités',
    idPrefix: 'moq',
    thresholds: [
      { value: 25, count: 0 },
      { value: 50, count: 4 },
      { value: 100, count: 9 },
    ],
    selected: null,
    hasCounts: false,
    labelFor: (value: number) => `≤ ${value}`,
  }

  it('propose un seul choix : des radios d’un même groupe, « toutes » coché par défaut', () => {
    const wrapper = mount(ThresholdFacet, { props })

    const radios = wrapper.findAll<HTMLInputElement>('input[type="radio"]')
    expect(radios.map((radio) => radio.attributes('name'))).toEqual(['moq', 'moq', 'moq', 'moq'])
    expect(radios.map((radio) => radio.element.checked)).toEqual([true, false, false, false])
    expect(texts(wrapper.findAll('label'))).toEqual([
      'Toutes les quantités',
      '≤ 25',
      '≤ 50',
      '≤ 100',
    ])
  })

  it('remonte le seuil choisi, puis `null` pour le lever', async () => {
    const wrapper = mount(ThresholdFacet, { props: { ...props, selected: 50 } })

    expect(wrapper.get<HTMLInputElement>('#moq-50').element.checked).toBe(true)
    await wrapper.get('#moq-100').setValue(true)
    await wrapper.get('#moq-any').setValue(true)

    expect(wrapper.emitted('select')).toEqual([[100], [null]])
  })

  it('avec compteurs : les affiche, et masque un seuil vide sauf s’il est choisi', async () => {
    const wrapper = mount(ThresholdFacet, { props: { ...props, hasCounts: true } })

    expect(wrapper.find('#moq-25').exists()).toBe(false)
    expect(wrapper.get('label[for="moq-50"]').text()).toBe('≤ 504')

    await wrapper.setProps({ selected: 25 })
    expect(wrapper.find('#moq-25').exists()).toBe(true)
  })
})

describe('RangeInputs', () => {
  const mountInputs = (props: { min: number | null; max: number | null }) =>
    mount(RangeInputs, { props: { idPrefix: 'price', unit: '€', ...props } })

  it('rend deux champs numériques libellés, avec l’unité et les bornes en place', () => {
    const wrapper = mountInputs({ min: 1.5, max: null })

    expect(texts(wrapper.findAll('label'))).toEqual(['Min', 'Max'])
    expect(wrapper.get<HTMLInputElement>('#price-min').element.value).toBe('1.5')
    expect(wrapper.get<HTMLInputElement>('#price-max').element.value).toBe('')
    expect(wrapper.get('#price-min').attributes('type')).toBe('number')
    expect(wrapper.text()).toContain('€')
  })

  it('applique à la validation du champ, pas à chaque frappe', async () => {
    const wrapper = mountInputs({ min: null, max: null })
    const min = wrapper.get('#price-min')

    await type(min, '2')
    expect(wrapper.emitted('apply')).toBeUndefined()

    await min.trigger('change')
    expect(wrapper.emitted('apply')).toEqual([[{ min: 2, max: null }]])
  })

  it('applique à la touche Entrée', async () => {
    const wrapper = mountInputs({ min: null, max: null })

    await type(wrapper.get('#price-max'), '10')
    await wrapper.get('#price-max').trigger('keydown', { key: 'Enter' })
    // La sortie du champ qui suit valide la même saisie : elle ne repart pas.
    await wrapper.get('#price-max').trigger('change')

    expect(wrapper.emitted('apply')).toEqual([[{ min: null, max: 10 }]])
  })

  it('échange un minimum supérieur au maximum', async () => {
    const wrapper = mountInputs({ min: null, max: 3 })

    await wrapper.get('#price-min').setValue('9')

    expect(wrapper.emitted('apply')).toEqual([[{ min: 3, max: 9 }]])
    expect(wrapper.get<HTMLInputElement>('#price-min').element.value).toBe('3')
  })

  it('vider un champ ouvre la borne ; sans changement, rien n’est appliqué', async () => {
    const wrapper = mountInputs({ min: 2, max: 5 })

    await wrapper.get('#price-max').trigger('change')
    expect(wrapper.emitted('apply')).toBeUndefined()

    await wrapper.get('#price-min').setValue('')
    expect(wrapper.emitted('apply')).toEqual([[{ min: null, max: 5 }]])
  })

  it('reprend les bornes appliquées par le serveur', async () => {
    const wrapper = mountInputs({ min: 2, max: 5 })

    await wrapper.setProps({ min: null, max: null })

    expect(wrapper.get<HTMLInputElement>('#price-min').element.value).toBe('')
    expect(wrapper.get<HTMLInputElement>('#price-max').element.value).toBe('')
  })
})

describe('MoreFilters', () => {
  const slots = { default: '<p data-testid="inside">Contenu</p>' }

  it('replié d’emblée, le contenu reste dans le DOM', () => {
    const wrapper = mount(MoreFilters, { props: { activeCount: 0 }, slots })
    const toggle = wrapper.get('[data-testid="more-filters-toggle"]')

    expect(toggle.text()).toBe('Plus de filtres')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(isHidden(wrapper.get('[data-testid="more-filters"]'))).toBe(true)
    expect(wrapper.find('[data-testid="inside"]').exists()).toBe(true)
    expect(toggle.attributes('aria-controls')).toBe(
      wrapper.get('[data-testid="more-filters"]').attributes('id')
    )
  })

  it('se déplie et se replie au clic', async () => {
    const wrapper = mount(MoreFilters, { props: { activeCount: 0 }, slots })
    const toggle = wrapper.get('[data-testid="more-filters-toggle"]')

    await toggle.trigger('click')
    expect(toggle.text()).toBe('Moins de filtres')
    expect(isHidden(wrapper.get('[data-testid="more-filters"]'))).toBe(false)

    await toggle.trigger('click')
    expect(isHidden(wrapper.get('[data-testid="more-filters"]'))).toBe(true)
  })

  it('un filtre posé à l’intérieur l’ouvre d’emblée ; replié, il annonce leur nombre', async () => {
    const wrapper = mount(MoreFilters, { props: { activeCount: 2 }, slots })
    const toggle = wrapper.get('[data-testid="more-filters-toggle"]')

    expect(isHidden(wrapper.get('[data-testid="more-filters"]'))).toBe(false)

    await toggle.trigger('click')
    expect(toggle.text()).toBe('Plus de filtres (2)')
  })
})

describe('FacetGroup — un contrôle par type', () => {
  const base = { selectedIds: [], selectedRanges: [], hasCounts: false }

  it('liste : des cases ; mention « tous les critères cochés » en ET seulement', () => {
    const values = [makeFacetValue(1, 'Bille'), makeFacetValue(2, 'Roller')]
    const any = mount(FacetGroup, {
      props: { ...base, attribute: makeFacet({ slug: 'ink', name: 'Type', values }) },
    })
    const all = mount(FacetGroup, {
      props: {
        ...base,
        attribute: makeFacet({ slug: 'sizes', name: 'Tailles', values, filterMode: 'all' }),
      },
    })

    expect(any.findAll('input[type="checkbox"]')).toHaveLength(2)
    expect(any.find('[data-testid="facet-hint"]').exists()).toBe(false)
    expect(all.get('[data-testid="facet-hint"]').text()).toBe('Tous les critères cochés')
  })

  it('liste : remonte la valeur cochée', async () => {
    const wrapper = mount(FacetGroup, {
      props: {
        ...base,
        attribute: makeFacet({ slug: 'ink', values: [makeFacetValue(1, 'Bille')] }),
      },
    })

    await wrapper.get('#attr-1').setValue(true)
    expect(wrapper.emitted('toggle')).toEqual([[1, true]])
  })

  it('oui / non : une seule case « Oui », branchée sur l’attribut', async () => {
    const attribute = makeFacet({
      slug: 'refillable',
      name: 'Rechargeable',
      attributeId: 9,
      type: 'boolean',
      flagCount: 4,
    })
    const wrapper = mount(FacetGroup, {
      props: { ...base, attribute, selectedFlagIds: [], hasCounts: true },
    })

    const inputs = wrapper.findAll<HTMLInputElement>('input[type="checkbox"]')
    expect(inputs).toHaveLength(1)
    expect(wrapper.get('label').text()).toBe('Oui4')
    expect(wrapper.find('[data-testid="facet-hint"]').exists()).toBe(false)

    await inputs[0].setValue(true)
    expect(wrapper.emitted('toggleFlag')).toEqual([[9, true]])

    await wrapper.setProps({ selectedFlagIds: [9] })
    expect(wrapper.get<HTMLInputElement>('#attr-flag-9').element.checked).toBe(true)
  })

  it('oui / non sans aucun « oui » : masqué avec compteurs, sauf s’il est coché', async () => {
    const attribute = makeFacet({ slug: 'f', attributeId: 9, type: 'boolean', flagCount: 0 })
    const wrapper = mount(FacetGroup, { props: { ...base, attribute, hasCounts: true } })

    expect(wrapper.find('#attr-flag-9').exists()).toBe(false)
    await wrapper.setProps({ selectedFlagIds: [9] })
    expect(wrapper.find('#attr-flag-9').exists()).toBe(true)
  })

  it('nombre à tranches : une case par tranche', async () => {
    const attribute = makeFacet({
      slug: 'capacity',
      type: 'number',
      unit: 'ml',
      ranges: [
        { minValue: null, maxValue: 300, count: null },
        { minValue: 300, maxValue: 500, count: null },
      ],
    })
    const wrapper = mount(FacetGroup, { props: { ...base, attribute } })

    expect(texts(wrapper.findAll('label'))).toEqual(['< 300 ml', '300–500 ml'])
    expect(wrapper.find('#attr-bounds-capacity-min').exists()).toBe(false)

    await wrapper.get('#attr-range-capacity-1').setValue(true)
    expect(wrapper.emitted('toggleRange')).toEqual([['capacity', 300, 500, true]])
  })

  it('nombre sans tranches : champs min et max, préremplis par l’intervalle posé', async () => {
    const attribute = makeFacet({ slug: 'pages', name: 'Pages', type: 'number', unit: 'p.' })
    const wrapper = mount(FacetGroup, {
      props: {
        ...base,
        attribute,
        selectedRanges: [{ slug: 'pages', minValue: 50, maxValue: null }],
        hasCounts: true,
      },
    })

    expect(wrapper.findAll('input[type="checkbox"]')).toHaveLength(0)
    expect(wrapper.get<HTMLInputElement>('#attr-bounds-pages-min').element.value).toBe('50')

    await wrapper.get('#attr-bounds-pages-max').setValue('200')
    expect(wrapper.emitted('bounds')).toEqual([['pages', { min: 50, max: 200 }]])
  })

  it('liste sans valeur à proposer : groupe masqué', () => {
    const wrapper = mount(FacetGroup, {
      props: {
        ...base,
        attribute: makeFacet({ slug: 'ink', values: [makeFacetValue(1, 'Bille', { count: 0 })] }),
        hasCounts: true,
      },
    })

    expect(wrapper.find('fieldset').exists()).toBe(false)
  })
})

describe('NumericFacetGroup et CertificationFacet', () => {
  it('prix : le slot (champs min et max) garde le groupe affiché sans tranche', () => {
    const facet = {
      hasCounts: true,
      buckets: [{ index: 0, minValue: null, maxValue: 1, count: 0 }],
    }
    const props = { title: 'Prix unitaire HT', idPrefix: 'price', facet, selectedIndices: [] }

    const without = mount(NumericFacetGroup, { props })
    const withSlot = mount(NumericFacetGroup, {
      props,
      slots: { default: '<p data-testid="free">libre</p>' },
    })

    expect(without.find('fieldset').exists()).toBe(false)
    expect(withSlot.get('fieldset').attributes('aria-label')).toBe('Prix unitaire HT')
    expect(withSlot.find('[data-testid="free"]').exists()).toBe(true)
  })

  it('certifications : filtre en ET, la mention le dit', () => {
    const wrapper = mount(CertificationFacet, {
      props: {
        facet: {
          hasCounts: false,
          certifications: [{ id: 1, slug: 'gots', name: 'GOTS', domain: 'textile', count: null }],
        },
        selectedIds: [],
      },
    })

    expect(wrapper.get('[data-testid="facet-hint"]').text()).toBe('Tous les critères cochés')
  })
})
