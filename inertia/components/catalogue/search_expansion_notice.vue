<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/i18n'
import BaseAlert from '~/components/base/base_alert.vue'
import BaseButton from '~/components/base/base_button.vue'
import type { SearchExpansionType } from '#shared/types/search_interpretation'

/**
 * Bandeau du catalogue pour une demande vague (« un cadeau pour un salon écolo ») :
 * la phrase ne nommait aucun produit, la recherche porte sur des produits proposés
 * à sa place. Le bandeau le dit et permet de revenir à la phrase d'origine.
 */
const props = defineProps<{
  expansion?: SearchExpansionType | null
}>()

defineEmits<{ revert: [query: string] }>()

const { t } = useI18n()

const terms = computed(() => props.expansion?.terms.join(', ') ?? '')
</script>

<template>
  <BaseAlert v-if="expansion" tone="info" data-testid="search-expansion">
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span>{{ t('products.searchExpansion.notice', { terms }) }}</span>
      <BaseButton variant="link" class="text-body-sm" @click="$emit('revert', expansion.from)">
        {{ t('products.searchExpansion.revert', { query: expansion.from }) }}
      </BaseButton>
    </div>
  </BaseAlert>
</template>
