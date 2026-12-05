<script setup lang="ts">
import { Image as ImageIcon, X } from 'lucide-vue-next'
import { useI18n } from '~/i18n'

/**
 * Pastille « photo » sous la barre de recherche : la recherche courante part
 * d'une photo. `thumbnail` est la miniature locale (data URL fabriquée dans le
 * navigateur, jamais relue depuis le serveur) ; absente — autre onglet, stockage
 * indisponible — une icône la remplace. `token` est le jeton de recherche auquel
 * la miniature appartient (exposé en `data-token`).
 */
defineProps<{ thumbnail?: string | null; token?: string | null }>()

defineEmits<{ remove: [] }>()

const { t } = useI18n()
</script>

<template>
  <div
    data-testid="search-image-chip"
    class="inline-flex shrink-0 items-center gap-1.5 rounded-pill bg-brand-subtle py-1 pr-1 pl-1 text-caption font-semibold text-indigo-600"
  >
    <img
      v-if="thumbnail"
      :src="thumbnail"
      alt=""
      data-testid="search-image-thumbnail"
      :data-token="token ?? undefined"
      class="size-6 rounded-pill object-cover"
    />
    <span v-else class="inline-flex size-6 items-center justify-center">
      <ImageIcon :size="14" aria-hidden="true" />
    </span>
    {{ t('products.imageSearch.chip') }}
    <button
      type="button"
      :aria-label="t('products.imageSearch.removeChip')"
      :title="t('products.imageSearch.removeChip')"
      class="inline-flex size-5 cursor-pointer items-center justify-center rounded-pill hover:bg-indigo-500 hover:text-white"
      @click="$emit('remove')"
    >
      <X :size="12" aria-hidden="true" />
    </button>
  </div>
</template>
