<script setup lang="ts">
import { computed } from 'vue'
import { Link } from '@adonisjs/inertia/vue'
import { ArrowRight, Image as ImageIcon } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import { urlFor } from '~/client'
import type { SearchPreviewStatus } from '~/composables/use_search_preview'
import type { SearchPreviewProductType } from '#shared/types/search'

/**
 * Aperçu des premiers produits sous la barre de recherche (hors catalogue).
 * Liste `listbox` pilotée au clavier par le champ (`aria-activedescendant`) ;
 * l'état (chargement, nombre de résultats, panne) est annoncé par `aria-live`.
 * `inline` : rendu dans le flux (recherche plein écran sur mobile) plutôt qu'en
 * panneau flottant.
 */
const props = defineProps<{
  listId: string
  status: SearchPreviewStatus
  products: SearchPreviewProductType[]
  total: number
  term: string
  activeIndex: number
  allResultsUrl: string
  inline?: boolean
}>()

defineEmits<{ activate: [index: number] }>()

const { t, locale } = useI18n()

// `idle` n'est jamais affiché (le panneau est fermé) : la clé ne sert qu'au typage.
const STATUS_KEYS: Record<SearchPreviewStatus, string> = {
  idle: 'common.search.loading',
  loading: 'common.search.loading',
  unavailable: 'common.search.unavailable',
  ready: 'common.search.count',
}

const statusText = computed(() => {
  if (props.status === 'ready' && props.total === 0) {
    return t('common.search.empty', { term: props.term })
  }
  return t(STATUS_KEYS[props.status], { count: props.total })
})

function productUrl(product: SearchPreviewProductType): string {
  return urlFor('products.show', { locale: locale.value, slug: product.slug })
}
</script>

<template>
  <div
    data-testid="search-preview"
    class="overflow-hidden bg-card"
    :class="
      inline
        ? 'mt-3'
        : 'absolute inset-x-0 top-full z-40 mt-2 rounded-xl border border-hairline shadow-elevation-3'
    "
  >
    <p role="status" aria-live="polite" class="px-4 py-2.5 text-caption text-text-muted">
      {{ statusText }}
    </p>

    <ul :id="listId" role="listbox" :aria-label="t('common.search.suggestions')">
      <li
        v-for="(product, index) in products"
        :id="`${listId}-option-${index}`"
        :key="product.id"
        role="option"
        :aria-selected="index === activeIndex"
        @mouseenter="$emit('activate', index)"
      >
        <Link
          :href="productUrl(product)"
          tabindex="-1"
          class="flex items-center gap-3 px-4 py-2"
          :class="index === activeIndex ? 'bg-brand-subtle' : ''"
        >
          <img
            v-if="product.imageUrl"
            :src="product.imageUrl"
            alt=""
            width="40"
            height="40"
            loading="lazy"
            decoding="async"
            class="size-10 shrink-0 rounded-md bg-sunken object-cover"
          />
          <span
            v-else
            class="flex size-10 shrink-0 items-center justify-center rounded-md bg-sunken text-text-muted"
            aria-hidden="true"
          >
            <ImageIcon :size="18" :stroke-width="1.5" />
          </span>
          <span class="min-w-0 flex-1 truncate text-body-sm font-semibold text-text-primary">
            {{ product.name ?? product.slug }}
          </span>
          <span
            v-if="product.priceMin"
            class="text-tabular shrink-0 text-body-sm font-semibold text-indigo-600"
          >
            {{ product.priceMin }} {{ product.currency }}
          </span>
        </Link>
      </li>
    </ul>

    <Link
      v-if="status === 'ready' && total > 0"
      :href="allResultsUrl"
      data-testid="search-preview-all"
      class="flex items-center justify-between gap-2 border-t border-hairline px-4 py-3 text-body-sm font-semibold text-indigo-600 hover:bg-sunken"
    >
      {{ t('common.search.seeAll', { count: total }) }}
      <ArrowRight :size="16" aria-hidden="true" />
    </Link>
  </div>
</template>
