<script setup lang="ts">
import { computed } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import { useI18n } from '~/i18n'
import BaseAlert from '~/components/base/base_alert.vue'
import { productQualityAlertLines } from '#shared/helpers/product_quality'
import type { ProductQualityCounts, ProductQualityFilter } from '#shared/types/product_quality'

/**
 * Encart « produits publiés incomplets » : une ligne par famille de manque
 * (images, texte fr/en, caractéristique obligatoire, origine), chacune avec un
 * lien vers la liste filtrée (`hrefFor`). Rien n'est affiché sans manque.
 * `scope` choisit le texte : catalogue du fournisseur ou toute la plateforme.
 */
const props = defineProps<{
  counts: ProductQualityCounts
  scope: 'supplier' | 'platform'
  hrefFor: (filter: ProductQualityFilter) => string
}>()

const { t } = useI18n()

const lines = computed(() => productQualityAlertLines(props.counts))
</script>

<template>
  <BaseAlert
    v-if="counts.total > 0"
    tone="warning"
    :title="t(`products.quality.alert.${scope}`)"
    data-testid="product-quality-alert"
  >
    <ul class="flex flex-col gap-1">
      <li
        v-for="line in lines"
        :key="line.filter"
        :data-testid="`product-quality-alert-${line.filter}`"
      >
        {{ t(`products.quality.alert.${line.key}`, { count: line.count }) }}
        <Link :href="hrefFor(line.filter)" class="ml-1 font-semibold underline">
          {{ t('products.quality.alert.view') }}
        </Link>
      </li>
    </ul>
  </BaseAlert>
</template>
