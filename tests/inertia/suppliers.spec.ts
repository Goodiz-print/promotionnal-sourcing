import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { comboboxOptions } from './support/combobox'

const translations = {
  'suppliers.index.title': 'Annuaire des fournisseurs',
  'suppliers.index.subtitle': 'Parcourez les fournisseurs.',
  'suppliers.index.searchLabel': 'Recherche',
  'suppliers.index.searchPlaceholder': 'Nom…',
  'suppliers.index.country': 'Pays',
  'suppliers.index.allCountries': 'Tous les pays',
  'suppliers.index.empty': 'Aucun fournisseur.',
  'suppliers.index.previous': 'Précédent',
  'suppliers.index.next': 'Suivant',
  'suppliers.index.resultsCount':
    '{count, plural, =0 {Aucun fournisseur} one {# fournisseur} other {# fournisseurs}}',
  'suppliers.index.emptyHint': 'Élargissez votre recherche.',
  'products.card.madeInEurope': 'Fabriqué en Europe',
  'suppliers.show.website': 'Visiter le site',
  'suppliers.show.profile': 'Profil fournisseur',
  'suppliers.show.products': 'Catalogue',
  'suppliers.show.noProducts': 'Aucun produit.',
  'supplier.fields.deliveryScope': 'Périmètre de livraison',
  'supplier.fields.minOrderQuantity': 'Quantité minimum',
  'supplier.fields.deliveryDays': 'Délai de livraison',
  'supplier.fields.responseTimeDays': 'Délai de réponse',
  'supplier.deliveryScope.europe': 'Europe',
  'documents.title': 'Documents',
  'documents.kinds.catalogue': 'Catalogue',
  'suppliers.show.salesTeam': 'Équipe commerciale',
  'suppliers.show.salesTeamHint': 'Les commerciaux qui suivent votre pays.',
  'supplier.contacts.allCountries': 'Tous les pays',
}

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return {
    usePage: () => m.inertiaPage(translations),
    router: { get: vi.fn() },
    Head: m.HeadStub,
  }
})
vi.mock('~/client', () => ({ urlFor: () => '/fr/suppliers' }))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { template: '<a><slot /></a>' },
}))

const { default: Index } = await import('~/pages/suppliers/index.vue')
const { default: Show } = await import('~/pages/suppliers/show.vue')
const { default: ProductCard } = await import('~/components/product_card.vue')

function supplier(slug: string, name: string) {
  return {
    id: slug.length,
    name,
    slug,
    country: 'FR',
    website: null,
    email: null,
    phone: null,
    description: 'desc',
    logoUrl: null,
    isActive: true,
    createdAt: '2026-07-10T00:00:00.000Z',
    updatedAt: null,
  }
}

function product() {
  return {
    id: 1,
    supplierId: 1,
    categoryId: 1,
    name: 'Crayon',
    slug: 'p1',
    reference: 'TST-000001',
    description: null,
    priceMin: '1.50',
    priceMax: '2.00',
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
    createdAt: '2026-07-10T00:00:00.000Z',
    updatedAt: null,
  }
}

const meta = { total: 2, perPage: 12, currentPage: 1, lastPage: 1 }

describe('suppliers/index.vue', () => {
  it('affiche une carte par fournisseur + la barre de filtres', () => {
    const wrapper = mount(Index, {
      props: {
        suppliers: {
          data: [supplier('eurogoods', 'EuroGoods'), supplier('nordic', 'Nordic')],
          meta,
        },
        filters: { search: null, country: null },
        countries: ['FR', 'SE'],
      },
    })

    expect(wrapper.text()).toContain('EuroGoods')
    expect(wrapper.text()).toContain('Nordic')
    expect(wrapper.text()).toContain('2 fournisseurs')
    expect(wrapper.find('#search').exists()).toBe(true)
    expect(comboboxOptions(wrapper, 'country')).toEqual(['Tous les pays', 'France', 'Suède'])
  })

  it('affiche un état vide', () => {
    const wrapper = mount(Index, {
      props: {
        suppliers: { data: [], meta: { ...meta, total: 0 } },
        filters: { search: null, country: null },
        countries: [],
      },
    })
    expect(wrapper.text()).toContain('Aucun fournisseur.')
  })
})

describe('suppliers/show.vue', () => {
  const products = [product()]

  /** Une seule page de produits, comme la sérialise le controller. */
  function pageOf<T>(data: T[]) {
    return { data, meta: { total: data.length, perPage: 24, currentPage: 1, lastPage: 1 } }
  }

  it('affiche le profil quand il existe + le catalogue', () => {
    const wrapper = mount(Show, {
      props: {
        contacts: [],
        products: pageOf(products),
        supplier: {
          ...supplier('eurogoods', 'EuroGoods'),
          supplierProfile: {
            id: 1,
            organizationId: 1,
            minOrderQuantity: 50,
            deliveryDays: 10,
            deliveryScope: 'europe',
            certifications: ['ISO 9001'],
            bio: 'Bonjour',
            responseTimeDays: 2,
            companyType: null,
            deliveryCountries: null,
            spokenLanguages: null,
            minOrderNote: null,
            quoteEmail: null,
            quoteEmailVerifiedAt: null,
            reportFrequency: 'none' as const,
            catalogueUpdateMode: null,
            catalogueUpdateFrequency: null,
            defaultOriginScope: null,
            isFoundingPartner: false,
            foundingPartnerUntil: null,
            createdAt: '2026-07-10T00:00:00.000Z',
            updatedAt: null,
          },
          documents: [
            {
              id: 1,
              kind: 'catalogue',
              originalName: 'catalogue-2026.pdf',
              sizeBytes: 1572864,
              url: 'https://cellar.test/catalogue.pdf',
            },
          ],
        },
      },
    })

    expect(wrapper.text()).toContain('Profil fournisseur')
    expect(wrapper.text()).toContain('Europe')
    expect(wrapper.text()).toContain('ISO 9001')
    expect(wrapper.text()).toContain('Crayon')
    expect(wrapper.text()).toContain('Documents')
    expect(wrapper.text()).toContain('catalogue-2026.pdf')
    expect(wrapper.text()).toContain('1.5 MB')
    expect(wrapper.find('a[href="https://cellar.test/catalogue.pdf"]').exists()).toBe(true)
  })

  it('masque le profil pour un fournisseur non lié', () => {
    const wrapper = mount(Show, {
      props: {
        contacts: [],
        products: pageOf([]),
        supplier: {
          ...supplier('nordic', 'Nordic'),
          supplierProfile: null,
          documents: [],
        },
      },
    })

    expect(wrapper.text()).not.toContain('Profil fournisseur')
    expect(wrapper.text()).toContain('Aucun produit.')
    expect(wrapper.text()).not.toContain('Documents')
    // Sans contact envoyé par le serveur, la section n'existe pas.
    expect(wrapper.text()).not.toContain('Équipe commerciale')
  })

  it("affiche l'équipe commerciale envoyée par le serveur", () => {
    const wrapper = mount(Show, {
      props: {
        contacts: [
          {
            id: 7,
            name: 'Claire Martin',
            jobTitle: 'Key account',
            email: 'claire@nordic.test',
            phone: '+33 1 23 45 67 89',
            languages: ['fr'],
            countries: ['FR', 'BE'],
            position: 0,
            userId: null,
          },
          {
            id: 8,
            name: 'Ana Pop',
            jobTitle: null,
            email: 'ana@nordic.test',
            phone: null,
            languages: [],
            countries: [],
            position: 1,
            userId: 3,
          },
        ],
        products: pageOf([]),
        supplier: {
          ...supplier('nordic', 'Nordic'),
          supplierProfile: null,
          documents: [],
        },
      },
    })

    expect(wrapper.text()).toContain('Équipe commerciale')
    expect(wrapper.text()).toContain('Claire Martin')
    expect(wrapper.text()).toContain('Key account')
    expect(wrapper.find('a[href="mailto:claire@nordic.test"]').exists()).toBe(true)
    expect(wrapper.find('a[href="tel:+33 1 23 45 67 89"]').exists()).toBe(true)
    // Liste de pays vide : le contact couvre tous les pays.
    expect(wrapper.text()).toContain('Tous les pays')
  })
})

describe('product_card.vue', () => {
  it('formate une fourchette de prix', () => {
    const wrapper = mount(ProductCard, { props: { product: product() } })
    expect(wrapper.text()).toContain('1.50 – 2.00 EUR')
  })

  it('affiche le badge made-in-Europe et un pictogramme sans image', () => {
    const wrapper = mount(ProductCard, { props: { product: product() } })
    expect(wrapper.text()).toContain('Fabriqué en Europe')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('svg').exists()).toBe(true)
  })
})
