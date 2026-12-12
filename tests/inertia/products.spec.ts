import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { router } from '@inertiajs/vue3'
import type { CategoryFacetBarType } from '#shared/types/category'
import type { CertificationFacetBarType } from '#shared/types/certification'
import {
  MOQ_THRESHOLDS,
  PRICE_BUCKETS,
  type CatalogueNumericFacetsType,
} from '#shared/types/product'

const translations = {
  'products.index.title': 'Catalogue produits',
  'products.index.subtitle': 'Recherchez et filtrez les produits.',
  'products.index.sort.label': 'Trier par',
  'products.index.sort.relevance': 'Pertinence',
  'products.index.sort.price_asc': 'Prix croissant',
  'products.index.sort.newest': 'Nouveautés',
  'products.index.sort.moq_asc': 'Quantité minimum',
  'products.index.filtersButton': '{count, plural, =0 {Filtres} other {Filtres (#)}}',
  'products.index.closeFilters': 'Fermer les filtres',
  'products.index.category': 'Catégorie',
  'products.index.allCategories': 'Toutes les catégories',
  'products.index.resultsCount':
    '{count, plural, =0 {Aucun produit} one {# produit} other {# produits}}',
  'products.index.empty': 'Aucun produit ne correspond à votre recherche.',
  'products.index.searchUnavailable': 'La recherche est momentanément indisponible.',
  'products.imageSearch.similarity': 'Résultats visuellement proches de votre photo.',
  'products.imageSearch.expired': 'Cette recherche par photo a expiré.',
  'products.imageSearch.banner': 'Résultats pour votre photo : « {query} ».',
  'products.index.previous': 'Précédent',
  'products.index.next': 'Suivant',
  'products.index.loading': 'Chargement des produits…',
  'products.index.selectCategoryForFilters':
    'Sélectionnez une catégorie pour afficher ses filtres.',
  'products.index.filtersTitle': 'Filtres',
  'products.index.reset': 'Réinitialiser',
  'products.index.moreFilters': '{count, plural, =0 {Plus de filtres} other {Plus de filtres (#)}}',
  'products.index.lessFilters': 'Moins de filtres',
  'products.index.color.title': 'Couleur',
  'products.index.color.more': 'Plus de couleurs',
  'products.index.color.less': 'Moins de couleurs',
  'products.index.color.shades': 'Nuances',
  'products.index.allCriteria': 'Tous les critères cochés',
  'products.index.yes': 'Oui',
  'products.index.bounds.min': 'Min',
  'products.index.bounds.max': 'Max',
  'products.index.emptyHint': 'Élargissez vos critères.',
  'products.card.minQuantity': '{count, plural, one {Min. # pièce} other {Min. # pièces}}',
  'products.card.madeInEurope': 'Fabriqué en Europe',
  'products.card.eco': 'Éco-responsable',
  'products.card.new': 'Nouveauté',
  'products.index.rangeUnder': '< {max}',
  'products.index.rangeOver': '≥ {min}',
  'products.index.rangeBetween': '{min}–{max}',
  'products.index.price.title': 'Prix unitaire HT',
  'products.index.price.currency': '€',
  'products.index.moq.title': 'Quantité minimum',
  'products.index.moq.any': 'Toutes les quantités',
  'products.index.moq.atMost': '≤ {max}',
  'products.index.stock.title': 'Stock',
  'products.index.stock.in_stock': 'Disponible',
  'products.index.stock.out_of_stock': 'Épuisé',
  'products.index.stock.on_order': 'Sur commande',
  'products.index.certifications.title': 'Labels de conformité',
  'products.index.certifications.domains.environment': 'Environnement',
  'products.index.certifications.domains.textile': 'Textile',
  'products.show.backToCatalogue': 'Retour au catalogue',
  'documents.datasheet.title': 'Fiche technique',
  'products.show.viewImage': "Voir l'image",
  'products.show.minQuantity': 'Quantité minimum',
  'products.show.category': 'Catégorie',
  'products.show.origin': "Pays d'origine",
  'quote_cart.product.add': 'Ajouter au panier de devis',
  'products.show.packaging': 'Conditionnement',
  'products.show.cartonDimensions': 'Dimensions carton maître (L × l × H, mm)',
  'products.manage.fields.packageType': 'Type de conditionnement',
}

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return {
    usePage: () => m.inertiaPage(translations),
    router: { get: vi.fn(), on: vi.fn(() => vi.fn()) },
    Head: m.HeadStub,
  }
})
vi.mock('~/client', () => ({ urlFor: () => '/fr/products' }))
vi.mock('@adonisjs/inertia/vue', () => ({
  Link: { template: '<a><slot /></a>' },
}))

const { default: Index } = await import('~/pages/products/index.vue')
const { default: Show } = await import('~/pages/products/show.vue')
const { default: ProductGallery } = await import('~/components/product_gallery.vue')

function product(id: number, name: string, slug: string) {
  return {
    id,
    supplierId: 1,
    categoryId: 1,
    name,
    slug,
    reference: 'TST-000001',
    description: 'Un produit',
    priceMin: '1.50',
    priceMax: '2.00',
    currency: 'EUR',
    minQuantity: 100,
    imageUrl: null,
    cardImageUrl: null,
    originCountry: 'FR',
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
    originZone: 'france' as const,
    recycledContentPercent: null,
    cautionComment: null,
    isEco: false,
    printable: false,
    createdAt: '2026-07-11T00:00:00.000Z',
    updatedAt: null,
  }
}

function category(id: number, name: string, slug: string) {
  return {
    id,
    name,
    slug,
    parentId: null,
    description: null,
    synonyms: [],
    createdAt: '2026-07-11T00:00:00.000Z',
    updatedAt: null,
  }
}

function facetValue(id: number, label: string, hex: string | null, count: number | null) {
  return {
    id,
    attributeId: 1,
    value: label.toLowerCase(),
    label,
    slug: label.toLowerCase(),
    synonyms: [],
    hex,
    parentValueId: null,
    position: 0,
    createdAt: '2026-07-11T00:00:00.000Z',
    updatedAt: null,
    count,
  }
}

const facetBar: CategoryFacetBarType = {
  hasCounts: true,
  attributes: [
    {
      attributeId: 1,
      name: 'Couleur',
      slug: 'color',
      type: 'enum',
      unit: null,
      position: 1,
      isDefaultVisible: true,
      isMultiple: true,
      filterMode: 'any',
      flagCount: null,
      values: [
        facetValue(10, 'Bleu', '#1F5FBF', 3),
        // Compteur 0 : masquée dans la barre quand les compteurs sont dispo.
        facetValue(11, 'Rouge', '#D62828', 0),
      ],
      ranges: [],
    },
  ],
}

const emptyFacetBar: CategoryFacetBarType = { attributes: [], hasCounts: false }

const certificationFacet: CertificationFacetBarType = {
  hasCounts: true,
  certifications: [
    { id: 20, slug: 'gots', name: 'GOTS', domain: 'textile', count: 2 },
    // Compteur 0 : masquée dans la barre quand les compteurs sont dispo.
    { id: 21, slug: 'grs', name: 'GRS', domain: 'environment', count: 0 },
  ],
}

const emptyCertificationFacet: CertificationFacetBarType = {
  certifications: [],
  hasCounts: false,
}

// Facettes prix / quantité minimum : toutes les tranches avec un compteur > 0 pour
// qu'aucune ne soit masquée dans la barre ; la quantité minimum est un seuil « ≤ N ».
const numericFacets: CatalogueNumericFacetsType = {
  price: {
    hasCounts: true,
    buckets: PRICE_BUCKETS.map((bucket, index) => ({ ...bucket, index, count: 1 })),
  },
  moq: {
    hasCounts: true,
    thresholds: MOQ_THRESHOLDS.map((value) => ({ value, count: 1 })),
  },
}

// Barre d'attributs avec une tranche numérique cliquable (plan L125).
const facetBarWithRange: CategoryFacetBarType = {
  hasCounts: true,
  attributes: [
    {
      attributeId: 2,
      name: 'Grammage',
      slug: 'grammage',
      type: 'number',
      unit: 'g',
      position: 1,
      isDefaultVisible: true,
      isMultiple: false,
      filterMode: 'any',
      flagCount: null,
      values: [],
      ranges: [{ minValue: 400, maxValue: 600, count: 4 }],
    },
  ],
}

const meta = { total: 2, perPage: 12, currentPage: 1, lastPage: 1 }
const emptyFilters = {
  search: null,
  categoryId: 1,
  attributeFlagIds: [],
  attributeValueIds: [],
  certificationIds: [],
  supplierIds: [],
  originZones: [],
  stockStatuses: [],
  priceBuckets: [],
  priceFrom: null,
  attributeRanges: [],
  newOnly: false,
  ecoOnly: false,
  priceMax: null,
  moqMax: null,
  leadTimeMax: null,
  imageSearchId: null,
  expandedFrom: null,
}

describe('products/index.vue', () => {
  it('remplace la grille par des squelettes pendant le rechargement de la page', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mount(Index, {
        props: {
          searchUnavailable: false,
          sort: 'relevance' as const,
          products: { data: [product(1, 'Crayon Bleu', 'crayon-bleu')], meta },
          filters: emptyFilters,
          categories: [],
          facetBar,
          certificationFacet,
          numericFacets,
        },
      })
      const handlers = Object.fromEntries(
        vi.mocked(router.on).mock.calls.map(([event, handler]) => [event, handler])
      ) as Record<string, (event?: unknown) => void>

      handlers.start({
        detail: { visit: { method: 'get', url: new URL(window.location.href) } },
      })
      // Sous le délai anti-clignotement : la grille reste affichée.
      expect(wrapper.text()).toContain('Crayon Bleu')

      await vi.advanceTimersByTimeAsync(200)
      expect(wrapper.get('[role="status"]').attributes('aria-label')).toBe(
        'Chargement des produits…'
      )
      expect(wrapper.text()).not.toContain('Crayon Bleu')

      handlers.finish()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
      expect(wrapper.text()).toContain('Crayon Bleu')
    } finally {
      vi.useRealTimers()
    }
  })

  it('affiche une carte par produit + la barre de filtres par catégorie', () => {
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: false,
        sort: 'relevance' as const,
        products: {
          data: [product(1, 'Crayon Bleu', 'crayon-bleu'), product(2, 'Stylo Noir', 'stylo-noir')],
          meta,
        },
        filters: emptyFilters,
        categories: [category(1, 'Crayon', 'crayon')],
        facetBar,
        certificationFacet,
        numericFacets,
      },
    })

    expect(wrapper.text()).toContain('Crayon Bleu')
    expect(wrapper.text()).toContain('Stylo Noir')
    // Carte produit : MOQ et badge made-in-Europe rendus depuis le type.
    expect(wrapper.text()).toContain('Min. 100 pièces')
    expect(wrapper.text()).toContain('Fabriqué en Europe')
    // Le terme se saisit dans la barre de recherche globale, plus dans les filtres.
    expect(wrapper.find('#search').exists()).toBe(false)
    // Catégorie : un arbre (« Toutes les catégories » + la catégorie), plus de liste déroulante.
    expect(wrapper.find('#category').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="category-tree"] button')).toHaveLength(2)
    // La case « Fabriqué en Europe » a disparu : la provenance « Europe » la remplace.
    expect(wrapper.find('#madeInEurope').exists()).toBe(false)
    expect(wrapper.find('#origin-europe').exists()).toBe(true)
    // La valeur avec compteur > 0 est rendue, avec son badge ; celle à 0 masquée.
    expect(wrapper.find('#attr-10').exists()).toBe(true)
    expect(wrapper.find('#attr-11').exists()).toBe(false)
    expect(wrapper.text()).toContain('3')
    // Barre certifications (transverse aux catégories) : label avec compteur > 0
    // rendu, label à 0 masqué, titre et domaine affichés.
    expect(wrapper.text()).toContain('Labels de conformité')
    expect(wrapper.find('#certification-20').exists()).toBe(true)
    expect(wrapper.find('#certification-21').exists()).toBe(false)
  })

  it('carte : variante card en différé avec dimensions, repli sur l’original (#334)', () => {
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: false,
        sort: 'relevance' as const,
        products: {
          data: [
            {
              ...product(1, 'Crayon Bleu', 'crayon-bleu'),
              imageUrl: 'https://img.example/crayon.jpg',
              cardImageUrl: 'https://img.example/crayon-card.webp',
            },
            product(2, 'Stylo Noir', 'stylo-noir'),
          ],
          meta,
        },
        filters: emptyFilters,
        categories: [],
        facetBar,
        certificationFacet,
        numericFacets,
      },
    })

    const images = wrapper.findAll('[data-testid="product-card-image"]')
    // Le produit sans image garde son pictogramme : une seule balise image.
    expect(images).toHaveLength(1)
    expect(images[0].attributes()).toMatchObject({
      src: 'https://img.example/crayon-card.webp',
      loading: 'lazy',
      decoding: 'async',
      width: '400',
      height: '400',
    })
  })

  it('affiche un état vide', () => {
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: false,
        sort: 'relevance' as const,
        products: { data: [], meta: { ...meta, total: 0 } },
        filters: emptyFilters,
        categories: [],
        facetBar: emptyFacetBar,
        certificationFacet: emptyCertificationFacet,
        numericFacets,
      },
    })
    expect(wrapper.text()).toContain('Aucun produit ne correspond à votre recherche.')
  })

  describe('recherche par image', () => {
    const imagePage = (props: Record<string, unknown>) =>
      mount(Index, {
        props: {
          searchUnavailable: false,
          sort: 'relevance' as const,
          products: { data: [product(1, 'Crayon Bleu', 'crayon-bleu')], meta },
          filters: emptyFilters,
          categories: [],
          facetBar: emptyFacetBar,
          certificationFacet: emptyCertificationFacet,
          numericFacets,
          ...props,
        },
      })

    it('similarité : annonce des résultats visuellement proches', () => {
      const wrapper = imagePage({
        imageSearch: { active: true, mode: 'similarity', expired: false },
      })

      expect(wrapper.text()).toContain('Résultats visuellement proches de votre photo.')
    })

    it('repli mots-clés : rappelle le terme tiré de la photo', () => {
      const wrapper = imagePage({
        imageSearch: { active: true, mode: 'keywords', expired: false },
        filters: { ...emptyFilters, search: 'gourde inox' },
      })

      expect(wrapper.text()).toContain('Résultats pour votre photo : « gourde inox ».')
    })

    it('jeton périmé : invite à renvoyer la photo', () => {
      const wrapper = imagePage({ imageSearch: { active: false, mode: null, expired: true } })

      expect(wrapper.get('[data-testid="image-search-expired"]').text()).toBe(
        'Cette recherche par photo a expiré.'
      )
    })

    it('sans recherche par image, ou recherche indisponible : aucun bandeau photo', () => {
      expect(imagePage({}).text()).not.toContain('photo')

      const unavailable = imagePage({
        searchUnavailable: true,
        imageSearch: { active: true, mode: 'similarity', expired: false },
      })
      expect(unavailable.text()).not.toContain('Résultats visuellement proches')
    })
  })

  it("annonce l'indisponibilité de la recherche au lieu d'un état vide", () => {
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: true,
        sort: 'relevance' as const,
        products: { data: [], meta: { ...meta, total: 0 } },
        filters: emptyFilters,
        categories: [],
        facetBar: emptyFacetBar,
        certificationFacet: emptyCertificationFacet,
        numericFacets,
      },
    })
    expect(wrapper.text()).toContain('La recherche est momentanément indisponible.')
    expect(wrapper.text()).not.toContain('Aucun produit ne correspond à votre recherche.')
  })

  it('invite à choisir une catégorie quand aucune n’est sélectionnée', () => {
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: false,
        sort: 'relevance' as const,
        products: { data: [], meta: { ...meta, total: 0 } },
        filters: {
          search: null,
          categoryId: null,
          attributeFlagIds: [],
          attributeValueIds: [],
          certificationIds: [],
          supplierIds: [],
          originZones: [],
          stockStatuses: [],
          priceBuckets: [],
          priceFrom: null,
          attributeRanges: [],
          newOnly: false,
          ecoOnly: false,
          priceMax: null,
          moqMax: null,
          leadTimeMax: null,
          imageSearchId: null,
          expandedFrom: null,
        },
        categories: [category(1, 'Crayon', 'crayon')],
        facetBar: emptyFacetBar,
        certificationFacet: emptyCertificationFacet,
        numericFacets,
      },
    })
    expect(wrapper.text()).toContain('Sélectionnez une catégorie pour afficher ses filtres.')
  })

  it('n’affiche pas la facette Stock (désactivée pour le moment)', async () => {
    vi.mocked(router.get).mockClear()
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: false,
        sort: 'relevance' as const,
        products: { data: [], meta: { ...meta, total: 0 } },
        filters: emptyFilters,
        categories: [category(1, 'Crayon', 'crayon')],
        facetBar: emptyFacetBar,
        certificationFacet: emptyCertificationFacet,
        numericFacets,
      },
    })

    expect(wrapper.find('#stock-in_stock').exists()).toBe(false)
    expect(wrapper.find('#stock-out_of_stock').exists()).toBe(false)
    expect(wrapper.find('#stock-on_order').exists()).toBe(false)
    expect(router.get).not.toHaveBeenCalled()
  })

  it('affiche les tranches de prix et pousse l’index de la tranche cochée', async () => {
    vi.mocked(router.get).mockClear()
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: false,
        sort: 'relevance' as const,
        products: { data: [], meta: { ...meta, total: 0 } },
        filters: emptyFilters,
        categories: [category(1, 'Crayon', 'crayon')],
        facetBar: emptyFacetBar,
        certificationFacet: emptyCertificationFacet,
        numericFacets,
      },
    })

    // Facettes transverses toujours affichées, libellés rendus depuis les bornes.
    expect(wrapper.text()).toContain('Prix unitaire HT')
    expect(wrapper.text()).toContain('Quantité minimum')
    // Premier bucket prix (« < 1 € ») cliquable ; on coche le 3ᵉ (index 2 : 3–5 €).
    // L'id utilise un préfixe slug stable (`price`), jamais le titre localisé.
    expect(wrapper.find('#numeric-price-0').exists()).toBe(true)
    await wrapper.find('#numeric-price-2').setValue(true)

    expect(router.get).toHaveBeenCalledTimes(1)
    const params = vi.mocked(router.get).mock.calls[0][1] as { priceBuckets?: number[] }
    expect(params.priceBuckets).toEqual([2])
  })

  it('quantité minimum : un seuil « ≤ N » à choisir, le plafond hors liste reste proposé', async () => {
    vi.mocked(router.get).mockClear()
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: false,
        sort: 'relevance' as const,
        products: { data: [], meta: { ...meta, total: 0 } },
        filters: { ...emptyFilters, moqMax: 60 },
        categories: [category(1, 'Crayon', 'crayon')],
        facetBar: emptyFacetBar,
        certificationFacet: emptyCertificationFacet,
        numericFacets,
      },
    })

    // Plus de tranches de quantité : des seuils à choix unique, « Toutes » en tête.
    expect(wrapper.find('#numeric-moq-0').exists()).toBe(false)
    expect(wrapper.find('#moq-max').exists()).toBe(false)
    const radios = wrapper.findAll<HTMLInputElement>('input[type="radio"][name="moq"]')
    expect(radios.map((radio) => radio.element.closest('label')?.textContent?.trim())).toEqual([
      'Toutes les quantités',
      '≤ 251',
      '≤ 501',
      '≤ 60',
      '≤ 1001',
      '≤ 2501',
      '≤ 5001',
      '≤ 10001',
    ])
    expect(wrapper.get<HTMLInputElement>('#moq-60').element.checked).toBe(true)

    await wrapper.get('#moq-100').setValue(true)
    await wrapper.get('#moq-any').setValue(true)

    const [set, cleared] = vi
      .mocked(router.get)
      .mock.calls.map(([, params]) => params as Record<string, unknown>)
    expect(set.moqMax).toBe(100)
    expect(cleared.moqMax).toBeUndefined()
  })

  it('change de tri en conservant les filtres, et garde le tri en filtrant', async () => {
    vi.mocked(router.get).mockClear()
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: false,
        sort: 'price_asc' as const,
        products: { data: [], meta: { ...meta, total: 0 } },
        filters: { ...emptyFilters, search: 'mug', newOnly: true },
        categories: [category(1, 'Crayon', 'crayon')],
        facetBar: emptyFacetBar,
        certificationFacet: emptyCertificationFacet,
        numericFacets,
      },
    })

    await wrapper.get('#catalogue-sort').setValue('newest')
    await wrapper.get('#ecoOnly').setValue(true)

    const [sorted, filtered] = vi
      .mocked(router.get)
      .mock.calls.map(([, params]) => params as Record<string, unknown>)
    expect(sorted).toMatchObject({ sort: 'newest', search: 'mug', newOnly: 'true' })
    // Le tri courant (prop serveur) accompagne tout changement de filtre.
    expect(filtered).toMatchObject({ sort: 'price_asc', search: 'mug', ecoOnly: 'true' })
  })

  it('reprend les filtres du serveur quand ils changent hors de la barre de filtres', async () => {
    vi.mocked(router.get).mockClear()
    const props = {
      searchUnavailable: false,
      sort: 'relevance' as const,
      products: { data: [], meta: { ...meta, total: 0 } },
      filters: { ...emptyFilters, search: 'mug' },
      categories: [category(1, 'Crayon', 'crayon')],
      facetBar: emptyFacetBar,
      certificationFacet: emptyCertificationFacet,
      numericFacets,
    }
    const wrapper = mount(Index, { props })

    // Terme changé depuis la barre de recherche globale : nouvelle prop serveur.
    await wrapper.setProps({ filters: { ...emptyFilters, search: 'carnet' } })
    await wrapper.get('#newOnly').setValue(true)

    const params = vi.mocked(router.get).mock.calls[0][1] as Record<string, unknown>
    expect(params).toMatchObject({ search: 'carnet', newOnly: 'true' })
    // Tri par défaut : hors de l'URL.
    expect(params.sort).toBeUndefined()
  })

  it('propose « Réinitialiser » dès qu’un filtre est actif et vide tout', async () => {
    vi.mocked(router.get).mockClear()
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: false,
        sort: 'relevance' as const,
        products: { data: [], meta: { ...meta, total: 0 } },
        filters: { ...emptyFilters, newOnly: true, stockStatuses: ['in_stock'] },
        categories: [category(1, 'Crayon', 'crayon')],
        facetBar: emptyFacetBar,
        certificationFacet: emptyCertificationFacet,
        numericFacets,
      },
    })

    const reset = wrapper.findAll('button').find((button) => button.text() === 'Réinitialiser')
    expect(reset).toBeDefined()
    await reset!.trigger('click')

    expect(router.get).toHaveBeenCalledTimes(1)
    const params = vi.mocked(router.get).mock.calls[0][1] as Record<string, unknown>
    expect(params.categoryId).toBeUndefined()
    expect(params.newOnly).toBeUndefined()
    expect(params.stockStatuses).toBeUndefined()
    // Première page : le paramètre reste hors de l'URL.
    expect(params.page).toBeUndefined()
    // Plus aucun filtre actif → le bouton disparaît.
    expect(wrapper.findAll('button').some((button) => button.text() === 'Réinitialiser')).toBe(
      false
    )
  })

  it('masque « Réinitialiser » sans filtre actif', () => {
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: false,
        sort: 'relevance' as const,
        products: { data: [], meta: { ...meta, total: 0 } },
        filters: { ...emptyFilters, categoryId: null },
        categories: [],
        facetBar: emptyFacetBar,
        certificationFacet: emptyCertificationFacet,
        numericFacets,
      },
    })
    expect(wrapper.text()).not.toContain('Réinitialiser')
  })

  it('rend une tranche d’attribut EAV cliquable et pousse slug:min:max', async () => {
    vi.mocked(router.get).mockClear()
    const wrapper = mount(Index, {
      props: {
        searchUnavailable: false,
        sort: 'relevance' as const,
        products: { data: [], meta: { ...meta, total: 0 } },
        filters: emptyFilters,
        categories: [category(1, 'Crayon', 'crayon')],
        facetBar: facetBarWithRange,
        certificationFacet: emptyCertificationFacet,
        numericFacets,
      },
    })

    // La tranche « 400–600 g » est désormais une case cliquable (filtrage actif).
    const range = wrapper.find('#attr-range-grammage-0')
    expect(range.exists()).toBe(true)
    await range.setValue(true)

    expect(router.get).toHaveBeenCalledTimes(1)
    const params = vi.mocked(router.get).mock.calls[0][1] as { attributeRanges?: string[] }
    expect(params.attributeRanges).toEqual(['grammage:400:600'])
  })
})

describe('products/show.vue', () => {
  it('affiche le produit, le fournisseur, le prix et les facettes', () => {
    const wrapper = mount(Show, {
      props: {
        rfqContext: { canCreateRfq: true, inCartVariantIds: [] },
        product: {
          ...product(1, 'Crayon Aquarelle Bleu', 'crayon-aquarelle-bleu'),
          supplier: { slug: 'nordic-promo', name: 'Nordic Promo', country: 'SE' },
          category: { slug: 'crayon', name: 'Crayon' },
          attributes: [{ attributeSlug: 'color', attributeName: 'Couleur', label: 'Bleu' }],
          certifications: [],
          images: [
            {
              id: 1,
              url: 'https://img.example/a.jpg',
              position: 0,
              width: 800,
              height: 600,
              role: null,
              variants: [],
            },
          ],
          variants: [],
          priceTiers: [],
          documents: [
            {
              id: 3,
              originalName: 'fiche-crayon.pdf',
              sizeBytes: 2048,
              url: 'https://cellar.test/fiche.pdf',
              type: 'spec_sheet' as const,
            },
          ],
          packaging: null,
          markingPositions: [],
          markingPriceTiers: [],
        },
      },
    })

    expect(wrapper.text()).toContain('Fiche technique')
    expect(wrapper.find('a[href="https://cellar.test/fiche.pdf"]').text()).toBe('fiche-crayon.pdf')
    expect(wrapper.text()).toContain('Crayon Aquarelle Bleu')
    expect(wrapper.text()).toContain('Nordic Promo')
    expect(wrapper.text()).toContain('1.50 – 2.00 EUR')
    expect(wrapper.text()).toContain('Couleur')
    expect(wrapper.text()).toContain('Bleu')
    expect(wrapper.text()).toContain('Ajouter au panier de devis')
  })

  it('regroupe les dimensions du carton (L × l × H) avec — pour une dimension manquante', () => {
    const wrapper = mount(Show, {
      props: {
        rfqContext: { canCreateRfq: false, inCartVariantIds: [] },
        product: {
          ...product(2, 'Mug', 'mug'),
          supplier: { slug: 's', name: 'S', country: 'FR' },
          category: null,
          attributes: [],
          certifications: [],
          images: [],
          variants: [],
          priceTiers: [],
          documents: [],
          packaging: {
            packageType: 'Vrac',
            unitGrossWeightG: null,
            innerCartonQty: null,
            outerCartonQty: null,
            outerCartonLengthMm: 400,
            outerCartonWidthMm: null,
            outerCartonHeightMm: 250,
            outerCartonGrossWeightG: null,
            outerCartonVolumeM3: null,
          },
          markingPositions: [],
          markingPriceTiers: [],
        },
      },
    })

    expect(wrapper.text()).toContain('Conditionnement')
    expect(wrapper.text()).toContain('Vrac')
    // Largeur manquante → tiret cadratin à sa place.
    expect(wrapper.text()).toContain('400 × — × 250')
  })
})

describe('product_gallery.vue', () => {
  const image = (id: number, url: string, position: number) => ({
    id,
    url,
    position,
    width: 800,
    height: 600,
    role: null,
    variants: [],
  })

  it('affiche l’image principale + une miniature par image', () => {
    const wrapper = mount(ProductGallery, {
      props: {
        images: [
          image(1, 'https://img.example/a.jpg', 0),
          image(2, 'https://img.example/b.jpg', 1),
        ],
        fallbackUrl: null,
        alt: 'Produit',
      },
    })

    // 1 image principale + 2 miniatures.
    expect(wrapper.findAll('img')).toHaveLength(3)
    expect(wrapper.findAll('button')).toHaveLength(2)
  })

  it('sert les variantes (fiche en grand, carte en miniature) quand elles existent', () => {
    const wrapper = mount(ProductGallery, {
      props: {
        images: [
          {
            ...image(1, 'https://img.example/a.jpg', 0),
            variants: [
              {
                name: 'card' as const,
                url: 'https://img.example/a-card.webp',
                width: 400,
                height: 300,
              },
              {
                name: 'detail' as const,
                url: 'https://img.example/a-detail.webp',
                width: 800,
                height: 600,
              },
            ],
          },
          image(2, 'https://img.example/b.jpg', 1),
        ],
        fallbackUrl: null,
        alt: 'Produit',
      },
    })

    const sources = wrapper.findAll('img').map((img) => img.attributes('src'))
    // Image principale puis miniatures : l'image 2 n'a pas de variante → original.
    expect(sources).toEqual([
      'https://img.example/a-detail.webp',
      'https://img.example/a-card.webp',
      'https://img.example/b.jpg',
    ])
  })

  it('charge l’image principale immédiatement et les miniatures en différé (#334)', () => {
    const wrapper = mount(ProductGallery, {
      props: {
        images: [
          image(1, 'https://img.example/a.jpg', 0),
          image(2, 'https://img.example/b.jpg', 1),
        ],
        fallbackUrl: null,
        alt: 'Produit',
      },
    })

    const [main, ...thumbs] = wrapper.findAll('img')
    expect(main.attributes('loading')).toBe('eager')
    expect(main.attributes('fetchpriority')).toBe('high')
    expect(thumbs.map((thumb) => thumb.attributes('loading'))).toEqual(['lazy', 'lazy'])
  })

  it('se replie sur fallbackUrl quand la galerie est vide', () => {
    const wrapper = mount(ProductGallery, {
      props: { images: [], fallbackUrl: 'https://img.example/fallback.jpg', alt: 'Produit' },
    })

    expect(wrapper.find('img').attributes('src')).toBe('https://img.example/fallback.jpg')
    expect(wrapper.findAll('button')).toHaveLength(0)
  })

  it('ne rend aucune image sans galerie ni fallback', () => {
    const wrapper = mount(ProductGallery, {
      props: { images: [], fallbackUrl: null, alt: 'Produit' },
    })

    expect(wrapper.find('img').exists()).toBe(false)
  })
})
