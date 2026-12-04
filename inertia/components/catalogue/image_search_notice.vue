<script setup lang="ts">
import { useI18n } from '~/i18n'
import BaseAlert from '~/components/base/base_alert.vue'
import type { ImageSearchStateType } from '#shared/types/image_search'

/**
 * Bandeau du catalogue pour une recherche par image : jeton périmé (la photo est
 * à renvoyer), résultats par similarité visuelle, ou — en repli — par les
 * mots-clés tirés de la photo, posés comme terme modifiable.
 */
defineProps<{
  state?: ImageSearchStateType
  // Terme de recherche courant (mots-clés de la photo en mode `keywords`).
  term?: string | null
}>()

const { t } = useI18n()
</script>

<template>
  <BaseAlert v-if="state?.expired" tone="neutral" data-testid="image-search-expired">
    {{ t('products.imageSearch.expired') }}
  </BaseAlert>
  <BaseAlert v-else-if="state?.active && state.mode === 'similarity'" tone="info">
    {{ t('products.imageSearch.similarity') }}
  </BaseAlert>
  <BaseAlert v-else-if="state?.active && state.mode === 'keywords' && term" tone="info">
    {{ t('products.imageSearch.banner', { query: term }) }}
  </BaseAlert>
</template>
