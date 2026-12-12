<script setup lang="ts">
import FacetGroup from '~/components/catalogue/facet_group.vue'
import type { CatalogueFiltersBar } from '~/composables/use_catalogue_filters'
import type { CategoryFacetType } from '#shared/types/category'

/**
 * Suite de filtres d'attributs (bloc de la catégorie, ou sa partie rangée sous
 * « plus de filtres »), dans l'ordre reçu, chacun branché sur l'état de la barre.
 */
defineProps<{
  attributes: CategoryFacetType[]
  hasCounts: boolean
  bar: CatalogueFiltersBar
}>()
</script>

<template>
  <FacetGroup
    v-for="attribute in attributes"
    :key="attribute.attributeId"
    :attribute="attribute"
    :selected-ids="bar.state.attributeValueIds"
    :selected-ranges="bar.state.attributeRanges"
    :selected-flag-ids="bar.state.attributeFlagIds"
    :has-counts="hasCounts"
    @toggle="bar.toggleValue"
    @toggle-range="bar.toggleAttributeRange"
    @toggle-flag="bar.toggleAttributeFlag"
    @bounds="bar.setAttributeBounds"
  />
</template>
