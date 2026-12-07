<script setup lang="ts">
import { computed } from 'vue'
import { usePage } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import { PackageSearch } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import { urlFor } from '~/client'
import BaseEmptyState from '~/components/base/base_empty_state.vue'
import NearbyProducts from '~/components/catalogue/nearby_products.vue'
import { useSearchChipLabel } from '~/composables/use_search_chips'
import { catalogueUrlWithoutChip, catalogueUrlWithoutFilters } from '#shared/helpers/search_chips'
import type { SearchFallbackType, SearchRelaxationType } from '#shared/types/search_fallback'

/**
 * Recherche sans résultat : au lieu d'une page vide, des pistes en un clic —
 * relâcher un filtre (avec le nombre de produits obtenus), ouvrir une catégorie
 * où le terme trouve des produits, ou regarder les produits proches. Sans piste
 * (moteur muet, terme inconnu), seul le message reste.
 */
const props = defineProps<{ term: string; fallback?: SearchFallbackType }>()

const page = usePage()
const { t, locale } = useI18n()
const chipLabel = useSearchChipLabel()

const linkClass =
  'inline-flex items-center rounded-pill border border-input bg-card px-3.5 py-1.5 text-body-sm font-semibold text-indigo-600 hover:bg-brand-subtle'

const relaxations = computed(() =>
  (props.fallback?.relaxations ?? []).map((relaxation) => ({
    key: relaxation.chip ? `${relaxation.chip.param}:${relaxation.chip.value ?? ''}` : 'all',
    href: relaxedUrl(relaxation),
    text: relaxation.chip
      ? t('common.search.fallback.relax', {
          label: chipLabel(relaxation.chip),
          count: relaxation.count,
        })
      : t('common.search.fallback.relaxAll', { count: relaxation.count }),
  }))
)

function relaxedUrl({ chip }: SearchRelaxationType): string {
  const current = page.url ?? ''
  return chip ? catalogueUrlWithoutChip(current, chip) : catalogueUrlWithoutFilters(current)
}

function categoryUrl(categoryId: number): string {
  const query = new URLSearchParams({ search: props.term, categoryId: String(categoryId) })
  return `${urlFor('products.index', { locale: locale.value })}?${query}`
}
</script>

<template>
  <div data-testid="search-empty-state" class="flex flex-col gap-8">
    <BaseEmptyState
      :title="t('common.search.fallback.title', { term })"
      :description="t('common.search.fallback.hint')"
      :icon="PackageSearch"
      compact
    />

    <section
      v-if="relaxations.length > 0"
      data-testid="search-relaxations"
      class="flex flex-col gap-3"
    >
      <h2 class="text-heading-sm text-text-primary">
        {{ t('common.search.fallback.relaxTitle') }}
      </h2>
      <ul class="flex flex-wrap gap-2">
        <li v-for="relaxation in relaxations" :key="relaxation.key">
          <Link :href="relaxation.href" :class="linkClass">{{ relaxation.text }}</Link>
        </li>
      </ul>
    </section>

    <section
      v-if="fallback && fallback.categories.length > 0"
      data-testid="search-suggested-categories"
      class="flex flex-col gap-3"
    >
      <h2 class="text-heading-sm text-text-primary">
        {{ t('common.search.fallback.categoriesTitle') }}
      </h2>
      <ul class="flex flex-wrap gap-2">
        <li v-for="category in fallback.categories" :key="category.id">
          <Link :href="categoryUrl(category.id)" :class="linkClass">
            {{ category.name }}
            <span class="text-tabular ml-1.5 font-normal text-text-muted">{{
              category.count
            }}</span>
          </Link>
        </li>
      </ul>
    </section>

    <NearbyProducts v-if="fallback && fallback.nearby.length > 0" :products="fallback.nearby" />
  </div>
</template>
