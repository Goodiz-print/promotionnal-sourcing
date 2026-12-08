<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { useI18n } from '~/i18n'
import BaseAlert from '~/components/base/base_alert.vue'
import type { ProductQualityCounts } from '#shared/types/product_quality'

/**
 * Encart « produits publiés incomplets » : images manquantes (galerie vide ou
 * variante active sans image) et nom/description absents en fr ou en, chacun
 * avec un lien vers la liste filtrée. Rien n'est affiché sans manque.
 * `scope` choisit le texte : catalogue du fournisseur ou toute la plateforme.
 */
defineProps<{
  counts: ProductQualityCounts
  scope: 'supplier' | 'platform'
  imageHref: string
  translationHref: string
}>()

const { t } = useI18n()
</script>

<template>
  <BaseAlert
    v-if="counts.total > 0"
    tone="warning"
    :title="t(`products.quality.alert.${scope}`)"
    data-testid="product-quality-alert"
  >
    <ul class="flex flex-col gap-1">
      <li v-if="counts.missingImage > 0" data-testid="product-quality-alert-image">
        {{ t('products.quality.alert.missingImage', { count: counts.missingImage }) }}
        <Link :href="imageHref" class="ml-1 font-semibold underline">
          {{ t('products.quality.alert.view') }}
        </Link>
      </li>
      <li v-if="counts.missingTranslation > 0" data-testid="product-quality-alert-translation">
        {{ t('products.quality.alert.missingTranslation', { count: counts.missingTranslation }) }}
        <Link :href="translationHref" class="ml-1 font-semibold underline">
          {{ t('products.quality.alert.view') }}
        </Link>
      </li>
    </ul>
  </BaseAlert>
</template>
