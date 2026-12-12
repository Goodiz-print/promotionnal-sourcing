import { describe, it, expect, vi } from 'vitest'
import { reactive } from 'vue'
import { mount } from '@vue/test-utils'
import { ProductFormKey } from '~/components/products/form/types'
import type { AttributeWithValuesType } from '#shared/types/attribute'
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
  it('cocher une valeur met à jour attributeValueIds du formulaire', async () => {
    const form = reactive({ attributeValueIds: [] as number[] })
    const attributes: AttributeWithValuesType[] = [
      {
        id: 1,
        name: 'Couleur',
        slug: 'color',
        type: 'enum',
        unit: null,
        isFilterable: true,
        isMultiple: false,
        filterMode: 'any',
        isVariantAxis: false,
        createdAt: '2026-07-11T00:00:00.000Z',
        updatedAt: null,
        values: [
          {
            id: 10,
            attributeId: 1,
            value: 'blue',
            label: 'Bleu',
            slug: 'blue',
            synonyms: [],
            hex: '#1F5FBF',
            parentValueId: null,
            position: 0,
            createdAt: '2026-07-11T00:00:00.000Z',
            updatedAt: null,
          },
        ],
      },
    ]

    const wrapper = mount(ProductFacetsFields, {
      props: { attributes },
      global: { provide: { [ProductFormKey as symbol]: form } },
    })

    await wrapper.find('#facet-10').setValue(true)

    expect(form.attributeValueIds).toContain(10)
  })
})
