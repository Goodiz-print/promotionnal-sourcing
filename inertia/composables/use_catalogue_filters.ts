import { computed, reactive, watch } from 'vue'
import type { OriginZone, ProductDirectoryFilters, ProductStockStatus } from '#shared/types/product'
import {
  CATALOGUE_FLAGS,
  EMPTY_CATALOGUE_FILTERS,
  countActiveFilters,
  type CatalogueFlag,
} from '#shared/helpers/catalogue_filters'

import { withAttributeBounds } from '#shared/helpers/catalogue_filter_bar'
import type { NumericBounds } from '#shared/types/catalogue_filters'

export { CATALOGUE_FLAGS, EMPTY_CATALOGUE_FILTERS, type CatalogueFlag }

/** Copie profonde (tableaux et tranches) : l'état local ne partage rien avec les props. */
export function cloneCatalogueFilters(filters: ProductDirectoryFilters): ProductDirectoryFilters {
  return {
    ...filters,
    attributeValueIds: [...filters.attributeValueIds],
    attributeFlagIds: [...filters.attributeFlagIds],
    certificationIds: [...filters.certificationIds],
    supplierIds: [...filters.supplierIds],
    originZones: [...filters.originZones],
    stockStatuses: [...filters.stockStatuses],
    priceBuckets: [...filters.priceBuckets],
    attributeRanges: filters.attributeRanges.map((range) => ({ ...range })),
  }
}

/**
 * État local de la barre de filtres du catalogue. La barre est pilotée
 * localement puis remonte l'état complet via `onApply`. Chaque facette expose
 * son handler de coche / décoche. Le terme cherché n'est pas saisi ici (barre de
 * recherche globale) : il est repris des filtres serveur et conservé tel quel.
 *
 * `source` rend les filtres appliqués par le serveur : l'état local s'y
 * resynchronise à chaque réponse (terme changé depuis la barre de recherche,
 * retour arrière du navigateur), sans quoi il renverrait des filtres périmés.
 */
/** Ce que la barre de filtres reçoit du composable : état local et handlers. */
export type CatalogueFiltersBar = ReturnType<typeof useCatalogueFilters>

export function useCatalogueFilters(
  source: () => ProductDirectoryFilters,
  onApply: (filters: ProductDirectoryFilters) => void
) {
  const state = reactive<ProductDirectoryFilters>(cloneCatalogueFilters(source()))

  watch(source, (filters) => Object.assign(state, cloneCatalogueFilters(filters)))

  const hasActiveFilters = computed(() => Boolean(state.search) || countActiveFilters(state) > 0)

  function apply() {
    onApply(cloneCatalogueFilters(state))
  }

  function onCategory(categoryId: number | null) {
    state.categoryId = categoryId
    // Les facettes dépendent de la catégorie : on repart d'une sélection vide pour
    // ne pas garder des valeurs/tranches qui n'appartiennent pas à la nouvelle catégorie.
    state.attributeValueIds = []
    state.attributeFlagIds = []
    state.attributeRanges = []
    apply()
  }

  function setFlag(key: CatalogueFlag, value: boolean) {
    state[key] = value
    apply()
  }

  function toggleOriginZone(zone: OriginZone, checked: boolean) {
    state.originZones = checked
      ? [...state.originZones, zone]
      : state.originZones.filter((value) => value !== zone)
    apply()
  }

  function toggleStockStatus(status: ProductStockStatus, checked: boolean) {
    state.stockStatuses = checked
      ? [...state.stockStatuses, status]
      : state.stockStatuses.filter((value) => value !== status)
    apply()
  }

  function toggleValue(valueId: number, checked: boolean) {
    state.attributeValueIds = checked
      ? [...state.attributeValueIds, valueId]
      : state.attributeValueIds.filter((id) => id !== valueId)
    apply()
  }

  function toggleCertification(certificationId: number, checked: boolean) {
    state.certificationIds = checked
      ? [...state.certificationIds, certificationId]
      : state.certificationIds.filter((id) => id !== certificationId)
    apply()
  }

  // Attribut oui / non : coché = le produit doit porter « oui ».
  function toggleAttributeFlag(attributeId: number, checked: boolean) {
    state.attributeFlagIds = checked
      ? [...state.attributeFlagIds, attributeId]
      : state.attributeFlagIds.filter((id) => id !== attributeId)
    apply()
  }

  function toggleSupplier(supplierId: number, checked: boolean) {
    state.supplierIds = checked
      ? [...state.supplierIds, supplierId]
      : state.supplierIds.filter((id) => id !== supplierId)
    apply()
  }

  // Tranches de prix : liste d'index cochés dans la liste fermée partagée.
  function toggleBucket(index: number, checked: boolean) {
    state.priceBuckets = checked
      ? [...state.priceBuckets, index]
      : state.priceBuckets.filter((value) => value !== index)
    apply()
  }

  // Quantité minimum : un seul seuil « ≤ N » (`null` = aucun).
  function setMoqMax(value: number | null) {
    state.moqMax = value
    apply()
  }

  // Intervalle de prix libre, bornes incluses (`null` = borne ouverte).
  function setPriceBounds(priceFrom: number | null, priceMax: number | null) {
    state.priceFrom = priceFrom
    state.priceMax = priceMax
    apply()
  }

  // Tranche d'attribut EAV (plan L125) : identifiée par slug + bornes `[min, max[`.
  function toggleAttributeRange(
    slug: string,
    minValue: number | null,
    maxValue: number | null,
    checked: boolean
  ) {
    state.attributeRanges = checked
      ? [...state.attributeRanges, { slug, minValue, maxValue }]
      : state.attributeRanges.filter(
          (range) =>
            !(range.slug === slug && range.minValue === minValue && range.maxValue === maxValue)
        )
    apply()
  }

  // Intervalle libre d'un attribut numérique sans tranches : un seul par attribut,
  // `[min, max[` comme les tranches (`null` = borne ouverte).
  function setAttributeBounds(slug: string, bounds: NumericBounds) {
    state.attributeRanges = withAttributeBounds(state.attributeRanges, slug, bounds)
    apply()
  }

  /** Vide tous les filtres (recherche comprise) et recharge le catalogue. */
  function reset() {
    Object.assign(state, cloneCatalogueFilters(EMPTY_CATALOGUE_FILTERS))
    apply()
  }

  return {
    state,
    hasActiveFilters,
    onCategory,
    setFlag,
    toggleOriginZone,
    toggleStockStatus,
    toggleValue,
    toggleCertification,
    toggleAttributeFlag,
    toggleSupplier,
    toggleBucket,
    setMoqMax,
    setPriceBounds,
    toggleAttributeRange,
    setAttributeBounds,
    reset,
  }
}
