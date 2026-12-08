<script setup lang="ts">
import { useI18n } from '~/i18n'
import BaseBadge from '~/components/base/base_badge.vue'
import type { ProductQualityIssue } from '#shared/types/product_quality'

/** Un badge d'avertissement par manque de la fiche (image, variante, traduction fr/en). */
defineProps<{ issues: ProductQualityIssue[] }>()

const { t } = useI18n()
</script>

<template>
  <BaseBadge
    v-for="issue in issues"
    :key="issue"
    tone="warning"
    :data-testid="`quality-badge-${issue}`"
  >
    {{ t(`products.quality.issues.${issue}`) }}
  </BaseBadge>
</template>
