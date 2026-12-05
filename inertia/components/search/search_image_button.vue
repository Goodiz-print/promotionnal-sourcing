<script setup lang="ts">
import { Camera } from 'lucide-vue-next'
import { useI18n } from '~/i18n'

/**
 * Bouton « appareil photo » de la barre de recherche, à droite dans le champ :
 * il ouvre le panneau de recherche par image (`SearchImagePanel`).
 */
defineProps<{ open: boolean; panelId: string }>()

defineEmits<{ toggle: [] }>()

const { t } = useI18n()
</script>

<template>
  <button
    type="button"
    data-testid="search-image-button"
    :aria-label="t('products.imageSearch.button')"
    :title="t('products.imageSearch.button')"
    :aria-expanded="open"
    :aria-controls="open ? panelId : undefined"
    class="absolute right-2 inline-flex size-7 cursor-pointer items-center justify-center rounded-pill hover:bg-ink-100 hover:text-text-primary"
    :class="open ? 'bg-brand-subtle text-indigo-600' : 'text-text-muted'"
    @click="$emit('toggle')"
  >
    <Camera :size="16" aria-hidden="true" />
  </button>
</template>
