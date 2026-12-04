<script setup lang="ts">
import { ref } from 'vue'
import { Head } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import { PackageSearch } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import BasePageHeader from '~/components/base/base_page_header.vue'
import BaseDrawer from '~/components/base/base_drawer.vue'
import BaseCard from '~/components/base/base_card.vue'
import BaseAlert from '~/components/base/base_alert.vue'
import BaseEmptyState from '~/components/base/base_empty_state.vue'
import BasePagination from '~/components/base/base_pagination.vue'
import ProductCard from '~/components/product_card.vue'
import ProductCardSkeleton from '~/components/product_card_skeleton.vue'
import QuoteCartAddButton from '~/components/quote_cart/quote_cart_add_button.vue'
import { useVisitLoading } from '~/composables/use_visit_loading'
import { visitCatalogue } from '~/composables/use_catalogue_visit'
import CatalogueToolbar from '~/components/catalogue/catalogue_toolbar.vue'
import CatalogueFilters from '~/components/catalogue_filters.vue'
import SponsoredProducts from '~/components/ads/sponsored_products.vue'
import type { SponsoredProductType } from '#shared/types/ads'
import type { Paginated } from '#shared/types/pagination'
import type { CategoryType, CategoryFacetBarType } from '#shared/types/category'
import type { CertificationFacetBarType } from '#shared/types/certification'
import type { MarkingFacetBarType } from '#shared/types/marking'
import type { ProductSearchSort } from '#shared/types/search'
import { countActiveFilters } from '#shared/helpers/catalogue_filters'
import type {
  ProductType,
  ProductDirectoryFilters,
  CatalogueNumericFacetsType,
  CatalogueEnumFacetsType,
} from '#shared/types/product'

defineProps<{
  products: Paginated<ProductType>
  // Produits sponsorisés en tête de liste : ils respectent la recherche et les filtres.
  sponsored?: SponsoredProductType[]
  searchUnavailable: boolean
  filters: ProductDirectoryFilters
  sort: ProductSearchSort
  // Le terme vient d'une photo (recherche par image) ; bouton actif pour l'acheteur connecté.
  imageSearch?: boolean
  imageSearchEnabled?: boolean
  categories: CategoryType[]
  facetBar: CategoryFacetBarType
  certificationFacet: CertificationFacetBarType
  markingFacet?: MarkingFacetBarType
  numericFacets: CatalogueNumericFacetsType
  enumFacets?: CatalogueEnumFacetsType
}>()

const { t, locale } = useI18n()
const { loading } = useVisitLoading()

const filtersOpen = ref(false)

function visit(filters: ProductDirectoryFilters, sort: ProductSearchSort, page = 1) {
  visitCatalogue(locale.value, { filters, sort, page })
}
</script>

<template>
  <Head :title="t('products.index.title')" />

  <div class="flex flex-col gap-8">
    <BasePageHeader
      :title="t('products.index.title')"
      :description="t('products.index.subtitle')"
    />

    <div class="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside
        class="self-start max-lg:contents lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"
      >
        <BaseDrawer
          :open="filtersOpen"
          :title="t('products.index.filtersTitle')"
          :close-label="t('products.index.closeFilters')"
          @close="filtersOpen = false"
        >
          <BaseCard padding="md">
            <CatalogueFilters
              :filters="filters"
              :categories="categories"
              :facet-bar="facetBar"
              :certification-facet="certificationFacet"
              :marking-facet="markingFacet"
              :numeric-facets="numericFacets"
              :enum-facets="enumFacets"
              :image-search-enabled="imageSearchEnabled"
              @apply="visit($event, sort)"
            />
          </BaseCard>
        </BaseDrawer>
      </aside>

      <div class="flex min-w-0 flex-col gap-4">
        <BaseAlert v-if="searchUnavailable" tone="warning">
          {{ t('products.index.searchUnavailable') }}
        </BaseAlert>

        <BaseAlert v-else-if="imageSearch && filters.search" tone="info">
          {{ t('products.imageSearch.banner', { query: filters.search }) }}
        </BaseAlert>

        <CatalogueToolbar
          v-if="!searchUnavailable"
          :total="products.meta.total"
          :sort="sort"
          :active-filters="countActiveFilters(filters)"
          @sort="visit(filters, $event)"
          @open-filters="filtersOpen = true"
        />

        <section
          v-if="!loading && sponsored && sponsored.length > 0"
          class="flex flex-col gap-3"
          :aria-label="t('ads.sponsored.title')"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 class="text-body-sm font-semibold text-text-secondary">
              {{ t('ads.sponsored.title') }}
            </h2>
            <p class="text-caption text-text-muted">{{ t('ads.sponsored.hint') }}</p>
          </div>
          <SponsoredProducts :items="sponsored" />
        </section>

        <div
          v-if="loading"
          role="status"
          class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          :aria-label="t('products.index.loading')"
        >
          <ProductCardSkeleton v-for="n in 6" :key="n" />
        </div>

        <BaseEmptyState
          v-else-if="!searchUnavailable && products.data.length === 0"
          :title="t('products.index.empty')"
          :description="t('products.index.emptyHint')"
          :icon="PackageSearch"
        />

        <div v-else-if="products.data.length > 0" class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div v-for="product in products.data" :key="product.id" class="relative">
            <Link
              route="products.show"
              :params="{ locale, slug: product.slug }"
              class="block h-full rounded-xl"
            >
              <ProductCard :product="product" />
            </Link>
            <QuoteCartAddButton
              class="absolute top-4 right-4"
              :product-id="product.id"
              :product-name="product.name ?? product.slug"
            />
          </div>
        </div>

        <BasePagination
          :meta="products.meta"
          :previous-label="t('products.index.previous')"
          :next-label="t('products.index.next')"
          @change="visit(filters, sort, $event)"
        />
      </div>
    </div>
  </div>
</template>
