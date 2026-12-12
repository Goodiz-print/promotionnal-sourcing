<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { ChevronDown, SlidersHorizontal } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import BaseButton from '~/components/base/base_button.vue'

/**
 * Bloc « plus de filtres » : range les filtres secondaires (filtres communs peu
 * utilisés, filtres de catégorie non « affichés par défaut ») derrière un
 * bouton. Replié d'emblée, sauf si l'un d'eux est posé (`activeCount`) : un
 * filtre actif ne doit jamais être caché. Le contenu reste dans le DOM.
 */
const props = defineProps<{
  // Nombre de filtres posés à l'intérieur du bloc.
  activeCount: number
}>()

const { t } = useI18n()

const toggled = ref<boolean | null>(null)
const open = computed(() => toggled.value ?? props.activeCount > 0)
const bodyId = useId()
</script>

<template>
  <div class="flex flex-col gap-5 border-t border-hairline pt-5">
    <BaseButton
      variant="secondary"
      size="sm"
      block
      :aria-expanded="open"
      :aria-controls="bodyId"
      data-testid="more-filters-toggle"
      @click="toggled = !open"
    >
      <template #icon><SlidersHorizontal class="size-4" aria-hidden="true" /></template>
      {{
        open
          ? t('products.index.lessFilters')
          : t('products.index.moreFilters', { count: activeCount })
      }}
      <ChevronDown
        class="size-4 shrink-0 transition-transform"
        :class="{ 'rotate-180': open }"
        aria-hidden="true"
      />
    </BaseButton>
    <div v-show="open" :id="bodyId" class="flex flex-col gap-5" data-testid="more-filters">
      <slot />
    </div>
  </div>
</template>
