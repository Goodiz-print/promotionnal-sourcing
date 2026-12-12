import { describe, it, expect, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import {
  EMPTY_CATALOGUE_FILTERS,
  cloneCatalogueFilters,
  useCatalogueFilters,
} from '~/composables/use_catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'

function setup(initial: Partial<ProductDirectoryFilters> = {}) {
  const source = ref<ProductDirectoryFilters>({ ...EMPTY_CATALOGUE_FILTERS, ...initial })
  const onApply = vi.fn<(filters: ProductDirectoryFilters) => void>()
  const filters = useCatalogueFilters(() => source.value, onApply)
  const applied = () => onApply.mock.calls.at(-1)![0]
  return { source, onApply, filters, applied }
}

describe('useCatalogueFilters', () => {
  it('oui / non : coche et décoche l’attribut, puis applique', () => {
    const { filters, applied, onApply } = setup({ attributeFlagIds: [4] })

    filters.toggleAttributeFlag(9, true)
    expect(applied().attributeFlagIds).toEqual([4, 9])

    filters.toggleAttributeFlag(4, false)
    expect(applied().attributeFlagIds).toEqual([9])
    expect(onApply).toHaveBeenCalledTimes(2)
  })

  it('tranches de prix : plusieurs tranches cochées s’ajoutent', () => {
    const { filters, applied } = setup()

    filters.toggleBucket(0, true)
    filters.toggleBucket(2, true)
    expect(applied().priceBuckets).toEqual([0, 2])

    filters.toggleBucket(0, false)
    expect(applied().priceBuckets).toEqual([2])
  })

  it('quantité minimum : un seul seuil, retirable', () => {
    const { filters, applied } = setup()

    filters.setMoqMax(100)
    expect(applied().moqMax).toBe(100)
    filters.setMoqMax(null)
    expect(applied().moqMax).toBeNull()
  })

  it('intervalle de prix libre : minimum et plafond posés ensemble', () => {
    const { filters, applied } = setup({ priceMax: 9 })

    filters.setPriceBounds(1.5, 4)
    expect(applied()).toMatchObject({ priceFrom: 1.5, priceMax: 4 })

    filters.setPriceBounds(null, null)
    expect(applied()).toMatchObject({ priceFrom: null, priceMax: null })
    expect(filters.hasActiveFilters.value).toBe(false)
  })

  it('changer de catégorie vide valeurs, oui / non et tranches d’attribut', () => {
    const { filters, applied } = setup({
      categoryId: 1,
      attributeValueIds: [10],
      attributeFlagIds: [4],
      attributeRanges: [{ slug: 'capacity', minValue: 0, maxValue: 500 }],
      originZones: ['europe'],
    })

    filters.onCategory(2)

    expect(applied()).toMatchObject({
      categoryId: 2,
      attributeValueIds: [],
      attributeFlagIds: [],
      attributeRanges: [],
      // Les filtres transverses sont conservés.
      originZones: ['europe'],
    })
  })

  it('revenir à « toutes les catégories » retire la catégorie et ses filtres', () => {
    const { filters, applied } = setup({ categoryId: 1, attributeValueIds: [10] })

    filters.onCategory(null)

    expect(applied()).toMatchObject({ categoryId: null, attributeValueIds: [] })
  })

  it('intervalle libre d’un attribut : un seul par attribut, retiré quand il est ouvert', () => {
    const { filters, applied } = setup({
      attributeRanges: [
        { slug: 'length', minValue: 10, maxValue: null },
        { slug: 'width', minValue: null, maxValue: 4 },
      ],
    })

    filters.setAttributeBounds('length', { min: 5, max: 20 })
    expect(applied().attributeRanges).toEqual([
      { slug: 'width', minValue: null, maxValue: 4 },
      { slug: 'length', minValue: 5, maxValue: 20 },
    ])

    filters.setAttributeBounds('length', { min: null, max: null })
    expect(applied().attributeRanges).toEqual([{ slug: 'width', minValue: null, maxValue: 4 }])
  })

  it('réinitialiser vide tout, prix minimum et oui / non compris', () => {
    const { filters, applied } = setup({ priceFrom: 2, attributeFlagIds: [4], moqMax: 50 })

    expect(filters.hasActiveFilters.value).toBe(true)
    filters.reset()

    expect(applied()).toEqual(EMPTY_CATALOGUE_FILTERS)
    expect(filters.hasActiveFilters.value).toBe(false)
  })

  it('se resynchronise avec les filtres du serveur, sans partager ses tableaux', async () => {
    const { source, filters } = setup()

    source.value = { ...EMPTY_CATALOGUE_FILTERS, attributeFlagIds: [7], priceFrom: 3 }
    await nextTick()

    expect(filters.state.attributeFlagIds).toEqual([7])
    expect(filters.state.priceFrom).toBe(3)
    expect(filters.state.attributeFlagIds).not.toBe(source.value.attributeFlagIds)
    expect(cloneCatalogueFilters(source.value)).toEqual(source.value)
  })
})
