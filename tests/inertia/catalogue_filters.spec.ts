import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import {
  catalogueTranslations,
  makeCategory,
  makeFacet,
  makeFacetValue,
} from './support/catalogue_fixtures'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import type { CategoryFacetBarType } from '#shared/types/category'
import {
  MOQ_THRESHOLDS,
  PRICE_BUCKETS,
  type CatalogueNumericFacetsType,
  type ProductDirectoryFilters,
} from '#shared/types/product'

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return { usePage: () => m.inertiaPage(catalogueTranslations) }
})

const { default: CatalogueFilters } = await import('~/components/catalogue_filters.vue')

// Moteur éteint (cas des tests navigateur) : aucun compteur nulle part.
const numericFacets: CatalogueNumericFacetsType = {
  price: {
    hasCounts: false,
    buckets: PRICE_BUCKETS.map((bucket, index) => ({ ...bucket, index, count: null })),
  },
  moq: { hasCounts: false, thresholds: MOQ_THRESHOLDS.map((value) => ({ value, count: null })) },
}

const commonFacetBar: CategoryFacetBarType = {
  hasCounts: false,
  attributes: [
    makeFacet({
      slug: 'color',
      name: 'Couleur',
      attributeId: 1,
      values: [makeFacetValue(10, 'Bleu', { hex: '#1F5FBF' })],
    }),
    makeFacet({
      slug: 'color-shade',
      name: 'Nuance',
      attributeId: 2,
      values: [makeFacetValue(20, 'Bleu marine', { hex: '#0B1F4B', parentValueId: 10 })],
    }),
    makeFacet({
      slug: 'material',
      name: 'Matière',
      attributeId: 3,
      values: [makeFacetValue(30, 'Coton')],
    }),
  ],
}

// Filtres de « Stylos » : la couleur et la matière y figurent aussi (liens de catégorie).
const facetBar: CategoryFacetBarType = {
  hasCounts: false,
  attributes: [
    makeFacet({
      slug: 'color',
      name: 'Couleur',
      attributeId: 1,
      values: commonFacetBar.attributes[0].values,
    }),
    makeFacet({
      slug: 'ink-type',
      name: 'Type',
      attributeId: 5,
      values: [makeFacetValue(50, 'Bille'), makeFacetValue(51, 'Roller')],
    }),
    makeFacet({
      slug: 'material',
      name: 'Matière',
      attributeId: 3,
      values: commonFacetBar.attributes[2].values,
    }),
    makeFacet({ slug: 'refillable', name: 'Rechargeable', attributeId: 6, type: 'boolean' }),
    makeFacet({
      slug: 'length',
      name: 'Longueur',
      attributeId: 7,
      type: 'number',
      unit: 'mm',
      isDefaultVisible: false,
    }),
  ],
}

const categories = [makeCategory(1, 'Écriture'), makeCategory(2, 'Stylos', 1)]

function mountBar(
  filters: Partial<ProductDirectoryFilters> = {},
  props: Record<string, unknown> = {}
) {
  const wrapper = mount(CatalogueFilters, {
    props: {
      filters: { ...EMPTY_CATALOGUE_FILTERS, ...filters },
      categories,
      facetBar: { attributes: [], hasCounts: false },
      commonFacetBar,
      certificationFacet: {
        hasCounts: false,
        certifications: [{ id: 90, slug: 'gots', name: 'GOTS', domain: 'textile', count: null }],
      },
      supplierFacet: {
        hasCounts: false,
        suppliers: [{ id: 80, name: 'Atelier du Nord', count: null }],
      },
      numericFacets,
      ...props,
    },
  })
  const applied = () => (wrapper.emitted('apply') as [ProductDirectoryFilters][]).at(-1)![0]
  return { wrapper, applied }
}

/** Titres des groupes, dans l'ordre d'affichage (boutons d'en-tête des sections). */
const sectionTitles = (wrapper: ReturnType<typeof mountBar>['wrapper'], scope = '') =>
  wrapper.findAll(`${scope} button[aria-controls][aria-expanded]`).map((button) => button.text())

describe('CatalogueFilters — barre acheteur', () => {
  it('affiche les filtres communs dans l’ordre du registre, sans catégorie choisie', () => {
    const { wrapper } = mountBar()

    expect(sectionTitles(wrapper)).toEqual([
      'Catégorie',
      'Provenance',
      'Couleur',
      'Matière',
      'Prix unitaire HT',
      'Quantité minimum',
      'Fournisseur',
      'Plus de filtres',
      'Labels de conformité',
    ])
    // Éco-responsable entre la quantité minimum et le fournisseur.
    const html = wrapper.html()
    expect(html.indexOf('id="moq-any"')).toBeLessThan(html.indexOf('id="ecoOnly"'))
    expect(html.indexOf('id="ecoOnly"')).toBeLessThan(html.indexOf('id="supplier-80"'))
    expect(wrapper.text()).toContain('Sélectionnez une catégorie pour afficher ses filtres.')
  })

  it('range certifications et nouveautés sous « plus de filtres », stock nulle part', () => {
    const { wrapper } = mountBar()
    const more = wrapper.get('[data-testid="more-filters"]')

    expect(more.attributes('style')).toContain('display: none')
    expect(more.find('#certification-90').exists()).toBe(true)
    expect(more.find('#newOnly').exists()).toBe(true)
    expect(more.find('#ecoOnly').exists()).toBe(false)
    expect(wrapper.find('[id^="stock-"]').exists()).toBe(false)
  })

  it('un filtre posé sous « plus de filtres » l’ouvre d’emblée', () => {
    const { wrapper } = mountBar({ newOnly: true })

    expect(wrapper.get('[data-testid="more-filters"]').attributes('style') ?? '').not.toContain(
      'display: none'
    )
    expect(wrapper.get<HTMLInputElement>('#newOnly').element.checked).toBe(true)
  })

  it('catégorie choisie : couleur et matière une seule fois, puis le bloc de la catégorie', () => {
    const { wrapper } = mountBar({ categoryId: 2 }, { facetBar })

    expect(wrapper.findAll('#attr-10')).toHaveLength(1)
    expect(wrapper.findAll('#attr-30')).toHaveLength(1)
    expect(sectionTitles(wrapper)).toEqual([
      'Catégorie',
      'Provenance',
      'Couleur',
      'Matière',
      'Prix unitaire HT',
      'Quantité minimum',
      'Fournisseur',
      // Bloc de la catégorie, dans l'ordre reçu, hors couleur et matière.
      'Type',
      'Rechargeable',
      'Plus de filtres',
      'Labels de conformité',
      // Filtre de catégorie non « affiché par défaut ».
      'Longueur',
    ])
    expect(wrapper.text()).not.toContain('Sélectionnez une catégorie')
    expect(
      wrapper.get('[data-testid="more-filters"]').find('#attr-bounds-length-min').exists()
    ).toBe(true)
  })

  it('choisir une catégorie dans l’arbre l’applique et vide les filtres d’attribut', async () => {
    const { wrapper, applied } = mountBar({ categoryId: 1, attributeValueIds: [50] }, { facetBar })
    const stylos = wrapper
      .findAll('[data-testid="category-tree"] button')
      .find((button) => button.text() === 'Stylos')!

    await stylos.trigger('click')

    expect(applied()).toMatchObject({ categoryId: 2, attributeValueIds: [] })
  })

  it('cocher deux valeurs d’un filtre de catégorie les cumule', async () => {
    const { wrapper, applied } = mountBar({ categoryId: 2 }, { facetBar })

    await wrapper.get('#attr-50').setValue(true)
    await wrapper.get('#attr-51').setValue(true)

    expect(applied().attributeValueIds).toEqual([50, 51])
  })

  it('couleur : une pastille et une nuance cochées rejoignent les valeurs d’attribut', async () => {
    const { wrapper, applied } = mountBar()

    await wrapper.get('#attr-10').setValue(true)
    await wrapper.get('#attr-20').setValue(true)

    expect(applied().attributeValueIds).toEqual([10, 20])
  })

  it('oui / non : la case « Oui » pose l’attribut', async () => {
    const { wrapper, applied } = mountBar({ categoryId: 2 }, { facetBar })

    await wrapper.get('#attr-flag-6').setValue(true)

    expect(applied().attributeFlagIds).toEqual([6])
  })

  it('prix : tranches et champs min / max dans le même groupe', async () => {
    const { wrapper, applied } = mountBar()

    await wrapper.get('#numeric-price-1').setValue(true)
    expect(applied().priceBuckets).toEqual([1])

    await wrapper.get('#price-min').setValue('2')
    await wrapper.get('#price-max').setValue('8.5')

    expect(applied()).toMatchObject({ priceFrom: 2, priceMax: 8.5, priceBuckets: [1] })
  })

  it('nombre sans tranches : les champs min et max posent un intervalle sur l’attribut', async () => {
    const { wrapper, applied } = mountBar({ categoryId: 2 }, { facetBar })

    await wrapper.get('#attr-bounds-length-min').setValue('120')

    expect(applied().attributeRanges).toEqual([{ slug: 'length', minValue: 120, maxValue: null }])
  })

  it('quantité minimum : un seul seuil à la fois', async () => {
    const { wrapper, applied } = mountBar()

    await wrapper.get('#moq-50').setValue(true)
    expect(applied().moqMax).toBe(50)
    await wrapper.get('#moq-250').setValue(true)
    expect(applied().moqMax).toBe(250)
  })

  it('reste utilisable sans barre commune ni fournisseur ni compteurs', async () => {
    const { wrapper, applied } = mountBar(
      {},
      { commonFacetBar: undefined, supplierFacet: undefined, categoryFacet: undefined }
    )

    expect(sectionTitles(wrapper)).toEqual([
      'Catégorie',
      'Provenance',
      'Prix unitaire HT',
      'Quantité minimum',
      'Plus de filtres',
      'Labels de conformité',
    ])
    await wrapper.get('#origin-europe').setValue(true)
    expect(applied().originZones).toEqual(['europe'])
  })

  it('« Réinitialiser » n’apparaît qu’avec un filtre posé, et vide tout', async () => {
    const { wrapper, applied } = mountBar({ priceFrom: 2, attributeFlagIds: [6] })
    const reset = () =>
      wrapper.findAll('button').find((button) => button.text() === 'Réinitialiser')

    await reset()!.trigger('click')

    expect(applied()).toEqual(EMPTY_CATALOGUE_FILTERS)
    expect(reset()).toBeUndefined()
  })
})
