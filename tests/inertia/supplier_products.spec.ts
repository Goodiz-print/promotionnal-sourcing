import { describe, it, expect, vi } from 'vitest'
import { reactive } from 'vue'
import { mount } from '@vue/test-utils'
import { ProductFormKey } from '~/components/products/form/types'
import type { CategoryAttributeType } from '#shared/types/category'
import type { ProductScalarAttributeInput } from '#shared/types/product'
import type { ProductQualityIssue } from '#shared/types/product_quality'

const translations = {
  'products.manage.index.title': 'Mes produits',
  'products.manage.index.empty': 'Aucun produit.',
  'products.manage.newProduct': 'Nouveau produit',
  'products.manage.edit': 'Modifier',
  'products.manage.delete': 'Supprimer',
  'products.manage.published': 'Publié',
  'products.manage.draft': 'Brouillon',
  'products.manage.noFacets': 'Aucune caractéristique.',
  'products.manage.facetPickCategory': 'Choisissez une catégorie.',
  'products.manage.facetFilters': 'Filtres de recherche',
  'products.manage.facetSheet': 'Caractéristiques de la fiche',
  'products.manage.facetUnknown': 'Non renseigné',
  'products.manage.facetYes': 'Oui',
  'products.manage.facetNo': 'Non',
  'products.manage.facetRequired': 'Obligatoire pour la publication',
  'products.quality.issues.missing_image': 'Image manquante',
  'products.quality.issues.missing_translation': 'Traduction FR/EN manquante',
  'products.quality.filters.empty': 'Aucun produit publié concerné.',
  'products.quality.filter': 'Afficher',
}

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return {
    usePage: () => m.inertiaPage(translations),
    router: { get: vi.fn(), delete: vi.fn() },
    Head: m.HeadStub,
  }
})
vi.mock('~/client', () => ({ urlFor: () => '/fr/supplier/products' }))
vi.mock('@adonisjs/inertia/vue', async () => {
  const { LinkStub } = await import('./support/inertia_mocks')
  return { Link: LinkStub }
})

const { default: Index } = await import('~/pages/supplier/products/index.vue')
const { default: BaseFileInput } = await import('~/components/base/base_file_input.vue')
const { default: ProductFacetsFields } =
  await import('~/components/products/form/product_facets_fields.vue')

function product(id: number, name: string, slug: string) {
  return {
    qualityIssues: [] as ProductQualityIssue[],
    id,
    supplierId: 1,
    categoryId: 1,
    name,
    slug,
    reference: 'TST-000001',
    supplierReference: '1',
    description: null,
    priceMin: null,
    priceMax: null,
    currency: 'EUR',
    minQuantity: null,
    imageUrl: null,
    cardImageUrl: null,
    originCountry: null,
    madeInEurope: true,
    isActive: true,
    brand: null,
    hsCode: null,
    isConfigurable: false,
    lifecycleStatus: 'active' as const,
    releasedAt: null,
    priceValidUntil: null,
    supplierCategoryRaw: null,
    leadTimeDays: null,
    rushService: false,
    rushLeadTimeDays: null,
    videoUrl: null,
    originZone: null,
    recycledContentPercent: null,
    cautionComment: null,
    isEco: false,
    printable: false,
    createdAt: '2026-07-11T00:00:00.000Z',
    updatedAt: null,
  }
}

describe('supplier/products/index.vue', () => {
  it('liste les produits + bouton nouveau', () => {
    const wrapper = mount(Index, {
      props: {
        products: [product(1, 'Crayon', 'crayon'), product(2, 'Stylo', 'stylo')],
        quality: null,
        switchTarget: null,
      },
    })
    expect(wrapper.text()).toContain('Crayon')
    expect(wrapper.text()).toContain('Stylo')
    expect(wrapper.text()).toContain('Nouveau produit')
  })

  it('affiche un état vide', () => {
    const wrapper = mount(Index, { props: { products: [], quality: null, switchTarget: null } })
    expect(wrapper.text()).toContain('Aucun produit.')
  })

  it('affiche un badge par manque du produit', () => {
    const wrapper = mount(Index, {
      props: {
        products: [
          {
            ...product(1, 'Crayon', 'crayon'),
            qualityIssues: ['missing_image', 'missing_translation'],
          },
        ],
        quality: null,
        switchTarget: null,
      },
    })
    expect(wrapper.find('[data-testid="quality-badge-missing_image"]').text()).toBe(
      'Image manquante'
    )
    expect(wrapper.find('[data-testid="quality-badge-missing_translation"]').exists()).toBe(true)
  })

  it('filtre actif sans résultat : état vide dédié, pas d’invitation à créer', () => {
    const wrapper = mount(Index, {
      props: { products: [], quality: 'missing_image', switchTarget: null },
    })
    expect(wrapper.find('[data-testid="quality-filter-empty"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Aucun produit.')
  })
})

describe('base_file_input.vue', () => {
  it('émet les fichiers sélectionnés sur change', async () => {
    const wrapper = mount(BaseFileInput, { props: { id: 'files', multiple: true } })
    const input = wrapper.find('input')
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })

    await input.trigger('change')

    expect(wrapper.emitted('change')?.[0]?.[0]).toHaveLength(1)
  })
})

describe('product_facets_fields.vue', () => {
  const stamp = '2026-07-11T00:00:00.000Z'
  const colorValue = (id: number, label: string) => ({
    id,
    attributeId: 1,
    value: label,
    label,
    slug: label.toLowerCase(),
    synonyms: [],
    hex: null,
    parentValueId: null,
    position: id,
    createdAt: stamp,
    updatedAt: null,
  })
  const facet = (overrides: Partial<CategoryAttributeType>): CategoryAttributeType => ({
    attributeId: 1,
    slug: 'color',
    name: 'Couleur',
    type: 'enum',
    unit: null,
    isRequiredForPublication: false,
    isFilter: true,
    isDefaultVisible: true,
    isMultiple: true,
    filterMode: 'any',
    position: 1,
    categoryId: 1,
    values: [colorValue(10, 'Bleu'), colorValue(11, 'Rouge')],
    ranges: [],
    ...overrides,
  })
  const formWith = () =>
    reactive({
      attributeValueIds: [] as number[],
      attributeScalars: [] as ProductScalarAttributeInput[],
    })
  const mountFacets = (facets: CategoryAttributeType[], form: ReturnType<typeof formWith>) =>
    mount(ProductFacetsFields, {
      props: { facets, categorySelected: true },
      global: { provide: { [ProductFormKey as symbol]: form } },
    })

  it('sans catégorie, invite à en choisir une', () => {
    const wrapper = mount(ProductFacetsFields, {
      props: { facets: [], categorySelected: false },
      global: { provide: { [ProductFormKey as symbol]: formWith() } },
    })

    expect(wrapper.text()).toContain('Choisissez une catégorie.')
  })

  it('cocher une valeur d’une liste multiple met à jour attributeValueIds', async () => {
    const form = formWith()
    const wrapper = mountFacets([facet({})], form)

    await wrapper.find('#facet-10').setValue(true)

    expect(form.attributeValueIds).toContain(10)
  })

  it('une liste simple remplace la valeur précédente', async () => {
    const form = formWith()
    form.attributeValueIds = [10]
    const wrapper = mountFacets([facet({ isMultiple: false })], form)

    await wrapper.find('select#facet-1').setValue('11')

    expect(form.attributeValueIds).toEqual([11])
  })

  it('saisir un nombre écrit une valeur scalaire avec son unité affichée', async () => {
    const form = formWith()
    const wrapper = mountFacets(
      [
        facet({
          attributeId: 2,
          slug: 'grammage',
          name: 'Grammage',
          type: 'number',
          unit: 'g/m²',
          values: [],
        }),
      ],
      form
    )

    expect(wrapper.text()).toContain('g/m²')
    await wrapper.find('input#facet-2').setValue('250')

    expect(form.attributeScalars).toEqual([
      { attributeId: 2, valueNumber: 250, valueBoolean: null, valueString: null },
    ])
  })

  it('oui / non écrit valueBoolean, « non renseigné » retire la ligne', async () => {
    const form = formWith()
    const wrapper = mountFacets(
      [
        facet({
          attributeId: 3,
          slug: 'recyclable',
          name: 'Recyclable',
          type: 'boolean',
          values: [],
        }),
      ],
      form
    )

    await wrapper.find('select#facet-3').setValue('yes')
    expect(form.attributeScalars).toEqual([
      { attributeId: 3, valueNumber: null, valueBoolean: true, valueString: null },
    ])

    await wrapper.find('select#facet-3').setValue('unknown')
    expect(form.attributeScalars).toEqual([])
  })
})
