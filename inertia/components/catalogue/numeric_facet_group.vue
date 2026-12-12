<script setup lang="ts">
import { computed } from 'vue'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import FacetSection from '~/components/catalogue/facet_section.vue'
import FacetOption from '~/components/catalogue/facet_option.vue'
import { useRangeLabel } from '~/composables/use_range_label'
import { isFacetOptionVisible } from '#shared/helpers/catalogue_filter_bar'
import type { NumericFacetBarType, NumericFacetBucketType } from '#shared/types/product'

const props = defineProps<{
  // Titre déjà localisé (« Prix », « Quantité minimum ») — texte de la légende.
  title: string
  // Préfixe stable (slug) des id de cases (« price », « moq ») — jamais le titre
  // localisé, qui contiendrait espaces/accents et produirait un id HTML invalide.
  idPrefix: string
  facet: NumericFacetBarType
  // Index des buckets cochés (dans la liste fermée partagée).
  selectedIndices: number[]
  // Unité / devise affichée après la borne (« € » pour le prix…). Optionnel.
  suffix?: string
}>()

const emit = defineEmits<{
  toggle: [index: number, checked: boolean]
}>()

const rangeLabel = useRangeLabel()

// Avec des compteurs, on masque les tranches à 0 — sauf celles déjà cochées, pour
// pouvoir les décocher. Sans compteur (moteur inerte), on affiche tout.
const visibleBuckets = computed<NumericFacetBucketType[]>(() =>
  props.facet.buckets.filter((bucket) =>
    isFacetOptionVisible({
      count: bucket.count,
      selected: props.selectedIndices.includes(bucket.index),
      hasCounts: props.facet.hasCounts,
    })
  )
)
</script>

<template>
  <!-- Le slot accueille une saisie libre (champs min et max) sous les tranches :
       le groupe reste alors affiché même sans tranche à proposer. -->
  <FacetSection v-if="visibleBuckets.length > 0 || $slots.default" :title="title">
    <BaseCheckbox
      v-for="bucket in visibleBuckets"
      :id="`numeric-${idPrefix}-${bucket.index}`"
      :key="bucket.index"
      :model-value="selectedIndices.includes(bucket.index)"
      @update:model-value="(checked) => emit('toggle', bucket.index, checked)"
    >
      <FacetOption
        :label="rangeLabel(bucket.minValue, bucket.maxValue, suffix)"
        :count="facet.hasCounts ? bucket.count : null"
      />
    </BaseCheckbox>
    <slot />
  </FacetSection>
</template>
