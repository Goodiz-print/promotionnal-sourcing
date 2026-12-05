<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import { useSearchChipLabel } from '~/composables/use_search_chips'
import type { SearchFilterChipType } from '#shared/types/search_interpretation'

/**
 * Pastilles des filtres actifs sous la barre de recherche : ceux qu'une phrase
 * validée a fait extraire (« moins de 2 € » devient « Prix max. 2 € ») comme ceux posés
 * à la main. Chaque pastille se retire d'un clic ; sur une seule ligne, défilable
 * horizontalement quand elles sont nombreuses.
 */
defineProps<{ chips: SearchFilterChipType[] }>()

defineEmits<{ remove: [chip: SearchFilterChipType] }>()

const { t } = useI18n()
const chipLabel = useSearchChipLabel()
</script>

<template>
  <ul
    data-testid="search-chips"
    :aria-label="t('common.search.chips.label')"
    class="flex items-center gap-2 overflow-x-auto"
  >
    <li
      v-for="chip in chips"
      :key="`${chip.param}:${chip.value ?? ''}`"
      :data-chip="chip.kind"
      class="inline-flex shrink-0 items-center gap-1 rounded-pill bg-brand-subtle py-1 pr-1 pl-3 text-caption font-semibold text-indigo-600"
    >
      {{ chipLabel(chip) }}
      <button
        type="button"
        :aria-label="t('common.search.chips.remove', { label: chipLabel(chip) })"
        :title="t('common.search.chips.remove', { label: chipLabel(chip) })"
        class="inline-flex size-5 cursor-pointer items-center justify-center rounded-pill hover:bg-indigo-500 hover:text-white"
        @click="$emit('remove', chip)"
      >
        <X :size="12" aria-hidden="true" />
      </button>
    </li>
  </ul>
</template>
