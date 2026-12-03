<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/i18n'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import FacetSection from '~/components/catalogue/facet_section.vue'
import FacetOption from '~/components/catalogue/facet_option.vue'
import type { MarkingFacetBarType } from '#shared/types/marking'

/**
 * Facette « techniques de marquage » du catalogue, transverse aux catégories.
 * Avec des compteurs, les techniques sans produit sont masquées, sauf celles
 * déjà cochées (pour pouvoir les décocher).
 */
const props = defineProps<{
  facet: MarkingFacetBarType
  selectedIds: number[]
}>()

defineEmits<{ toggle: [techniqueId: number, checked: boolean] }>()

const { t } = useI18n()

const visible = computed(() =>
  props.facet.techniques.filter(
    (technique) =>
      !props.facet.hasCounts ||
      technique.count === null ||
      technique.count > 0 ||
      props.selectedIds.includes(technique.id)
  )
)
</script>

<template>
  <FacetSection
    v-if="visible.length > 0"
    :title="t('products.index.marking.title')"
    :default-open="false"
  >
    <BaseCheckbox
      v-for="technique in visible"
      :id="`marking-${technique.id}`"
      :key="technique.id"
      :model-value="selectedIds.includes(technique.id)"
      @update:model-value="(checked) => $emit('toggle', technique.id, checked)"
    >
      <FacetOption
        :label="technique.name ?? technique.slug"
        :count="facet.hasCounts ? technique.count : null"
      />
    </BaseCheckbox>
  </FacetSection>
</template>
