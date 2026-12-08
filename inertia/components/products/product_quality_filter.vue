<script setup lang="ts">
import { computed } from 'vue'
import { router } from '@inertiajs/vue3'
import { urlFor } from '~/client'
import { useI18n } from '~/i18n'
import BaseSelect from '~/components/base/base_select.vue'
import { PRODUCT_QUALITY_FILTERS, type ProductQualityFilter } from '#shared/types/product_quality'

/**
 * Filtre « Mes produits » sur un manque (produits publiés sans image, ou sans
 * texte fr/en) : recharge la liste avec `?quality=`, ou sans filtre.
 */
const props = defineProps<{ quality: ProductQualityFilter | null }>()

const { t, locale } = useI18n()

const model = computed<ProductQualityFilter | ''>({
  get: () => props.quality ?? '',
  set: (value) =>
    router.get(
      urlFor('supplier.products.index', { locale: locale.value }),
      value ? { quality: value } : {},
      { preserveScroll: true }
    ),
})
</script>

<template>
  <div class="w-full sm:w-72">
    <BaseSelect id="product-quality-filter" v-model="model" :label="t('products.quality.filter')">
      <option value="">{{ t('products.quality.filters.all') }}</option>
      <option v-for="value in PRODUCT_QUALITY_FILTERS" :key="value" :value="value">
        {{ t(`products.quality.filters.${value}`) }}
      </option>
    </BaseSelect>
  </div>
</template>
