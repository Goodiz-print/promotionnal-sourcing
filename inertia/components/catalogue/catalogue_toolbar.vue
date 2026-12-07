<script setup lang="ts">
import { SlidersHorizontal } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import BaseButton from '~/components/base/base_button.vue'
import BaseSelect from '~/components/base/base_select.vue'
import { PRODUCT_SEARCH_SORTS, type ProductSearchSort } from '#shared/types/search'

/**
 * Barre au-dessus de la grille du catalogue : nombre de résultats (annoncé aux
 * lecteurs d'écran à chaque mise à jour), bouton « Filtres » avec son compteur
 * (mobile uniquement, ouvre le tiroir) et tri.
 */
defineProps<{
  total: number
  sort: ProductSearchSort
  activeFilters: number
}>()

defineEmits<{ sort: [sort: ProductSearchSort]; openFilters: [] }>()

const { t } = useI18n()
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <p
      aria-live="polite"
      data-testid="catalogue-count"
      class="text-tabular text-body-sm text-text-secondary"
    >
      {{ t('products.index.resultsCount', { count: total }) }}
    </p>

    <div class="flex items-center gap-3">
      <BaseButton
        variant="secondary"
        size="sm"
        class="lg:hidden"
        data-testid="catalogue-open-filters"
        @click="$emit('openFilters')"
      >
        <template #icon><SlidersHorizontal :size="16" aria-hidden="true" /></template>
        {{ t('products.index.filtersButton', { count: activeFilters }) }}
      </BaseButton>

      <div class="w-48">
        <BaseSelect
          id="catalogue-sort"
          :model-value="sort"
          :aria-label="t('products.index.sort.label')"
          @update:model-value="$emit('sort', $event)"
        >
          <option v-for="option in PRODUCT_SEARCH_SORTS" :key="option" :value="option">
            {{ t(`products.index.sort.${option}`) }}
          </option>
        </BaseSelect>
      </div>
    </div>
  </div>
</template>
