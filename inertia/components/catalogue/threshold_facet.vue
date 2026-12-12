<script setup lang="ts">
import { computed } from 'vue'
import BaseRadio from '~/components/base/base_radio.vue'
import FacetSection from '~/components/catalogue/facet_section.vue'
import FacetOption from '~/components/catalogue/facet_option.vue'
import { isFacetOptionVisible } from '#shared/helpers/catalogue_filter_bar'
import type { MoqThresholdType } from '#shared/types/product'

/**
 * Filtre à seuils « ≤ N » (quantité minimum) : **un seul choix**, donc des
 * boutons radio, le premier levant le seuil. Avec des compteurs, un seuil sans
 * produit est masqué, sauf celui qui est choisi.
 */
const props = defineProps<{
  // Titre et libellé du choix « aucun seuil », déjà localisés.
  title: string
  anyLabel: string
  // Préfixe stable des id et nom du groupe de radios (« moq »).
  idPrefix: string
  thresholds: MoqThresholdType[]
  selected: number | null
  hasCounts: boolean
  labelFor: (value: number) => string
}>()

defineEmits<{ select: [value: number | null] }>()

const visibleThresholds = computed(() =>
  props.thresholds.filter((threshold) =>
    isFacetOptionVisible({
      count: threshold.count,
      selected: threshold.value === props.selected,
      hasCounts: props.hasCounts,
    })
  )
)
</script>

<template>
  <FacetSection v-if="visibleThresholds.length > 0" :title="title">
    <BaseRadio
      :id="`${idPrefix}-any`"
      :name="idPrefix"
      :checked="selected === null"
      :label="anyLabel"
      @select="$emit('select', null)"
    />
    <BaseRadio
      v-for="threshold in visibleThresholds"
      :id="`${idPrefix}-${threshold.value}`"
      :key="threshold.value"
      :name="idPrefix"
      :checked="selected === threshold.value"
      @select="$emit('select', threshold.value)"
    >
      <FacetOption :label="labelFor(threshold.value)" :count="hasCounts ? threshold.count : null" />
    </BaseRadio>
  </FacetSection>
</template>
