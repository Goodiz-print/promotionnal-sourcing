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
import ImageSearchNotice from '~/components/catalogue/image_search_notice.vue'
import SearchExpansionNotice from '~/components/catalogue/search_expansion_notice.vue'
import SearchEmptyState from '~/components/catalogue/search_empty_state.vue'
import NearbyProducts from '~/components/catalogue/nearby_products.vue'
import CatalogueFilters from '~/components/catalogue_filters.vue'
import SponsoredProducts from '~/components/ads/sponsored_products.vue'
import type { SponsoredProductType } from '#shared/types/ads'
import type { Paginated } from '#shared/types/pagination'
import type { CategoryType, CategoryFacetBarType } from '#shared/types/category'
import type { CertificationFacetBarType } from '#shared/types/certification'
import type { SupplierFacetBarType } from '#shared/types/supplier'
import type { CategoryFacetCountsType } from '#shared/types/catalogue_filters'
import type { ProductSearchSort } from '#shared/types/search'
import type { SearchFallbackType } from '#shared/types/search_fallback'
import type { SearchExpansionType, SearchFilterChipType } from '#shared/types/search_interpretation'
import type { ImageSearchStateType } from '#shared/types/image_search'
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
  // Recherche par image attachée à l'URL (`image=<uuid>`) : mode, ou jeton périmé.
  imageSearch?: ImageSearchStateType
  categories: CategoryType[]
  // Compteurs de l'arbre des catégories (un parent compte ses sous-catégories).
  categoryFacet?: CategoryFacetCountsType
  facetBar: CategoryFacetBarType
  // Couleur (familles, nuances) et matière, disponibles sans catégorie.
  commonFacetBar?: CategoryFacetBarType
  certificationFacet: CertificationFacetBarType
  supplierFacet?: SupplierFacetBarType
  numericFacets: CatalogueNumericFacetsType
  enumFacets?: CatalogueEnumFacetsType
  // Pastilles des filtres actifs : rendues par le layout, sous la barre de recherche.
  searchChips?: SearchFilterChipType[]
  // Demande vague élargie à des noms de produits : phrase d'origine et produits cherchés.
  searchExpansion?: SearchExpansionType | null
  // Zéro ou peu de résultats : filtres à relâcher, produits proches, catégories.
  searchFallback?: SearchFallbackType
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
        class="self-start max-lg:contents lg:sticky lg:top-28 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto"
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
              :category-facet="categoryFacet"
              :facet-bar="facetBar"
              :common-facet-bar="commonFacetBar"
              :certification-facet="certificationFacet"
              :supplier-facet="supplierFacet"
              :numeric-facets="numericFacets"
              :enum-facets="enumFacets"
              @apply="visit($event, sort)"
            />
          </BaseCard>
        </BaseDrawer>
      </aside>

      <div class="flex min-w-0 flex-col gap-4">
        <BaseAlert v-if="searchUnavailable" tone="warning">
          {{ t('products.index.searchUnavailable') }}
        </BaseAlert>

        <ImageSearchNotice v-else :state="imageSearch" :term="filters.search" />

        <SearchExpansionNotice
          v-if="!searchUnavailable"
          :expansion="searchExpansion"
          @revert="visit({ ...filters, search: $event, expandedFrom: null }, sort)"
        />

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
          class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
          :aria-label="t('products.index.loading')"
        >
          <ProductCardSkeleton v-for="n in 8" :key="n" />
        </div>

        <SearchEmptyState
          v-else-if="!searchUnavailable && products.data.length === 0 && filters.search"
          :term="filters.search"
          :fallback="searchFallback"
        />

        <BaseEmptyState
          v-else-if="!searchUnavailable && products.data.length === 0"
          :title="t('products.index.empty')"
          :description="t('products.index.emptyHint')"
          :icon="PackageSearch"
        />

        <div
          v-else-if="products.data.length > 0"
          data-testid="catalogue-grid"
          class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
        >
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

        <!-- Peu de résultats : ce que la même recherche trouve sans le seuil de pertinence. -->
        <NearbyProducts
          v-if="!loading && products.data.length > 0 && searchFallback?.nearby.length"
          :products="searchFallback.nearby"
        />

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
