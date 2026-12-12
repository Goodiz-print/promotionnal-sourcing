<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/i18n'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import CategoryTree from '~/components/catalogue/category_tree.vue'
import CertificationFacet from '~/components/catalogue/certification_facet.vue'
import ColorSwatches from '~/components/catalogue/color_swatches.vue'
import EnumFacetGroup from '~/components/catalogue/enum_facet_group.vue'
import FacetGroup from '~/components/catalogue/facet_group.vue'
import NumericFacetGroup from '~/components/catalogue/numeric_facet_group.vue'
import RangeInputs from '~/components/catalogue/range_inputs.vue'
import SupplierFacet from '~/components/catalogue/supplier_facet.vue'
import ThresholdFacet from '~/components/catalogue/threshold_facet.vue'
import type { CatalogueFiltersBar } from '~/composables/use_catalogue_filters'
import { moqThresholdChoices } from '#shared/helpers/catalogue_filter_bar'
import {
  COLOR_ATTRIBUTE_SLUG,
  COLOR_SHADE_ATTRIBUTE_SLUG,
  MATERIAL_ATTRIBUTE_SLUG,
  type CatalogueBarFacets,
  type CommonFilterKey,
} from '#shared/types/catalogue_filters'
import { ORIGIN_ZONES, type OriginZone } from '#shared/types/product'

/**
 * Un filtre commun du registre (`COMMON_FILTER_REGISTRY`), rendu selon sa clé.
 * La barre itère sur le registre : l'ordre et la place (« plus de filtres ») ne
 * se décident pas ici. `stock` n'a pas de rendu : le registre le masque (#325).
 */
const props = defineProps<{
  filterKey: CommonFilterKey
  facets: CatalogueBarFacets
  bar: CatalogueFiltersBar
}>()

const { t } = useI18n()

const state = computed(() => props.bar.state)
const originLabel = (zone: OriginZone) => t(`products.index.origin.${zone}`)
const moqLabel = (max: number) => t('products.index.moq.atMost', { max })

// Seuils proposés, plus le plafond en place s'il vient d'ailleurs (requête
// interprétée, lien) : il doit rester visible et retirable.
const moqChoices = computed(() =>
  moqThresholdChoices(props.facets.numericFacets.moq.thresholds, state.value.moqMax)
)
</script>

<template>
  <CategoryTree
    v-if="filterKey === 'category'"
    :categories="facets.categories"
    :counts="facets.categoryFacet"
    :selected-id="state.categoryId"
    @select="bar.onCategory"
  />
  <EnumFacetGroup
    v-else-if="filterKey === 'origin'"
    :title="t('products.index.origin.title')"
    :options="ORIGIN_ZONES"
    :selected="state.originZones"
    :counts="facets.enumFacets?.origin"
    :label-for="originLabel"
    id-prefix="origin"
    @toggle="bar.toggleOriginZone"
  />
  <ColorSwatches
    v-else-if="filterKey === 'color'"
    :families="facets.attributes[COLOR_ATTRIBUTE_SLUG]"
    :shades="facets.attributes[COLOR_SHADE_ATTRIBUTE_SLUG]"
    :selected-ids="state.attributeValueIds"
    :has-counts="facets.hasAttributeCounts"
    @toggle="bar.toggleValue"
  />
  <FacetGroup
    v-else-if="filterKey === 'material' && facets.attributes[MATERIAL_ATTRIBUTE_SLUG]"
    :attribute="facets.attributes[MATERIAL_ATTRIBUTE_SLUG]"
    :selected-ids="state.attributeValueIds"
    :selected-ranges="state.attributeRanges"
    :has-counts="facets.hasAttributeCounts"
    @toggle="bar.toggleValue"
  />
  <!-- Prix : tranches, puis intervalle libre (deux champs, pas de curseur). -->
  <NumericFacetGroup
    v-else-if="filterKey === 'price'"
    :title="t('products.index.price.title')"
    id-prefix="price"
    :facet="facets.numericFacets.price"
    :selected-indices="state.priceBuckets"
    :suffix="t('products.index.price.currency')"
    @toggle="bar.toggleBucket"
  >
    <RangeInputs
      id-prefix="price"
      :min="state.priceFrom"
      :max="state.priceMax"
      :unit="t('products.index.price.currency')"
      step="0.01"
      @apply="(bounds) => bar.setPriceBounds(bounds.min, bounds.max)"
    />
  </NumericFacetGroup>
  <ThresholdFacet
    v-else-if="filterKey === 'moq'"
    :title="t('products.index.moq.title')"
    :any-label="t('products.index.moq.any')"
    id-prefix="moq"
    :thresholds="moqChoices"
    :selected="state.moqMax"
    :has-counts="facets.numericFacets.moq.hasCounts"
    :label-for="moqLabel"
    @select="bar.setMoqMax"
  />
  <div v-else-if="filterKey === 'eco'" class="border-t border-hairline pt-5">
    <BaseCheckbox
      id="ecoOnly"
      :model-value="state.ecoOnly"
      :label="t('products.index.ecoOnly')"
      @update:model-value="(checked: boolean) => bar.setFlag('ecoOnly', checked)"
    />
  </div>
  <SupplierFacet
    v-else-if="filterKey === 'supplier' && facets.supplierFacet"
    :facet="facets.supplierFacet"
    :selected-ids="state.supplierIds"
    @toggle="bar.toggleSupplier"
  />
  <CertificationFacet
    v-else-if="filterKey === 'certifications'"
    :facet="facets.certificationFacet"
    :selected-ids="state.certificationIds"
    @toggle="bar.toggleCertification"
  />
  <div v-else-if="filterKey === 'newOnly'" class="border-t border-hairline pt-5">
    <BaseCheckbox
      id="newOnly"
      :model-value="state.newOnly"
      :label="t('products.index.newOnly')"
      @update:model-value="(checked: boolean) => bar.setFlag('newOnly', checked)"
    />
  </div>
</template>
