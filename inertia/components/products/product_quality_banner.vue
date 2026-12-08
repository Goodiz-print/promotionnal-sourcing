<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/i18n'
import BaseAlert from '~/components/base/base_alert.vue'
import { formatLocaleCodes } from '#shared/helpers/product_quality'
import type { ProductQualityReport } from '#shared/types/product_quality'

/** Bandeau du formulaire produit : ce qu'il manque à la fiche (image, texte fr/en). */
const props = defineProps<{ quality: ProductQualityReport }>()

const { t } = useI18n()

const locales = computed(() => formatLocaleCodes(props.quality.missingLocales))
</script>

<template>
  <BaseAlert
    v-if="quality.issues.length > 0"
    tone="warning"
    :title="t('products.quality.edit.title')"
    data-testid="product-quality-banner"
  >
    <ul class="flex list-disc flex-col gap-1 pl-4">
      <li v-for="issue in quality.issues" :key="issue">
        {{ t(`products.quality.edit.${issue}`, { locales }) }}
      </li>
    </ul>
  </BaseAlert>
</template>
