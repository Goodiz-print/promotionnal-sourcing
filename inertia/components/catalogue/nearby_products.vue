<script setup lang="ts">
import { Link } from '@adonisjs/inertia/vue'
import { useI18n } from '~/i18n'
import ProductCard from '~/components/product_card.vue'
import type { ProductType } from '#shared/types/product'

/**
 * Section « Produits proches » : ce que la même recherche trouve sans le seuil
 * de pertinence. Annoncée comme approximative — ces produits ne répondent pas
 * exactement à la requête.
 */
defineProps<{ products: ProductType[] }>()

const { t, locale } = useI18n()
</script>

<template>
  <section
    data-testid="nearby-products"
    class="flex flex-col gap-3"
    :aria-label="t('common.search.fallback.nearbyTitle')"
  >
    <div class="flex flex-col gap-1">
      <h2 class="text-heading-sm text-text-primary">
        {{ t('common.search.fallback.nearbyTitle') }}
      </h2>
      <p class="text-body-sm text-text-secondary">{{ t('common.search.fallback.nearbyHint') }}</p>
    </div>
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <Link
        v-for="product in products"
        :key="product.id"
        route="products.show"
        :params="{ locale, slug: product.slug }"
        class="block h-full rounded-xl"
      >
        <ProductCard :product="product" />
      </Link>
    </div>
  </section>
</template>
