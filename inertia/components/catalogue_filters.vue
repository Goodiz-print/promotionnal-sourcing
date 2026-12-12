<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/i18n'
import BaseButton from '~/components/base/base_button.vue'
import AttributeFilters from '~/components/catalogue/attribute_filters.vue'
import CommonFilter from '~/components/catalogue/common_filter.vue'
import MoreFilters from '~/components/catalogue/more_filters.vue'
import { useCatalogueFilters } from '~/composables/use_catalogue_filters'
import {
  commonFilterKeys,
  countMoreFilters,
  layoutBarAttributes,
} from '#shared/helpers/catalogue_filter_bar'
import type { CatalogueBarFacets, CategoryFacetCountsType } from '#shared/types/catalogue_filters'
import type { CategoryType, CategoryFacetBarType } from '#shared/types/category'
import type { CertificationFacetBarType } from '#shared/types/certification'
import type { SupplierFacetBarType } from '#shared/types/supplier'
import type {
  CatalogueNumericFacetsType,
  CatalogueEnumFacetsType,
  ProductDirectoryFilters,
} from '#shared/types/product'

/**
 * Barre de filtres du catalogue côté acheteur (ADR 0009). Elle se construit sur
 * le registre des filtres communs (`COMMON_FILTER_REGISTRY` : ordre et place de
 * chaque filtre), puis ajoute le bloc de la catégorie choisie. Les filtres
 * secondaires (communs et de catégorie) sont rangés sous « plus de filtres ».
 */
const props = defineProps<{
  filters: ProductDirectoryFilters
  categories: CategoryType[]
  // Compteurs de l'arbre des catégories ; absents = arbre sans compteur.
  categoryFacet?: CategoryFacetCountsType
  // Filtres propres à la catégorie choisie (vide sans catégorie).
  facetBar: CategoryFacetBarType
  // Couleur (familles, nuances) et matière, disponibles sans catégorie.
  commonFacetBar?: CategoryFacetBarType
  certificationFacet: CertificationFacetBarType
  // Fournisseurs les plus fournis ; absente = facette non affichée.
  supplierFacet?: SupplierFacetBarType
  numericFacets: CatalogueNumericFacetsType
  // Compteurs provenance / stock ; absents = toutes les options affichées.
  enumFacets?: CatalogueEnumFacetsType
}>()

const emit = defineEmits<{
  apply: [filters: ProductDirectoryFilters]
}>()

const { t } = useI18n()

// Copie locale des filtres pilotée par le composable : la barre remonte l'état
// complet au parent via `apply`, et se resynchronise avec les filtres du serveur.
const bar = useCatalogueFilters(
  () => props.filters,
  (filters) => emit('apply', filters)
)
const { state, hasActiveFilters, reset } = bar

const defaultKeys = commonFilterKeys('default')
const moreKeys = commonFilterKeys('more')

// Couleur et matière ne s'affichent qu'une fois, parmi les filtres communs.
const layout = computed(() =>
  layoutBarAttributes(props.facetBar.attributes, props.commonFacetBar?.attributes ?? [])
)

const facets = computed<CatalogueBarFacets>(() => ({
  categories: props.categories,
  categoryFacet: props.categoryFacet,
  attributes: layout.value.common,
  hasAttributeCounts: props.commonFacetBar?.hasCounts ?? props.facetBar.hasCounts,
  certificationFacet: props.certificationFacet,
  supplierFacet: props.supplierFacet,
  numericFacets: props.numericFacets,
  enumFacets: props.enumFacets,
}))

const moreCount = computed(() => countMoreFilters(state, layout.value.categoryMore))
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-eyebrow text-text-muted">{{ t('products.index.filtersTitle') }}</h2>
      <BaseButton v-if="hasActiveFilters" variant="link" class="text-body-sm" @click="reset">
        {{ t('products.index.reset') }}
      </BaseButton>
    </div>

    <!-- Filtres communs, dans l'ordre du registre. -->
    <CommonFilter
      v-for="key in defaultKeys"
      :key="key"
      :filter-key="key"
      :facets="facets"
      :bar="bar"
    />

    <!-- Bloc de la catégorie : ses filtres « affichés par défaut », dans l'ordre reçu. -->
    <p
      v-if="state.categoryId === null"
      class="border-t border-hairline pt-5 text-body-sm text-text-muted"
    >
      {{ t('products.index.selectCategoryForFilters') }}
    </p>
    <AttributeFilters
      :attributes="layout.categoryDefault"
      :has-counts="facetBar.hasCounts"
      :bar="bar"
    />

    <MoreFilters :active-count="moreCount">
      <CommonFilter
        v-for="key in moreKeys"
        :key="key"
        :filter-key="key"
        :facets="facets"
        :bar="bar"
      />
      <AttributeFilters
        :attributes="layout.categoryMore"
        :has-counts="facetBar.hasCounts"
        :bar="bar"
      />
    </MoreFilters>
  </div>
</template>
