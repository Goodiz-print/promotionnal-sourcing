<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import { Search, X } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import { urlFor } from '~/client'
import SearchPreviewPanel from '~/components/search/search_preview_panel.vue'
import { useGlobalSearch } from '~/composables/use_global_search'
import { nextActiveIndex } from '#shared/helpers/search_bar'

/**
 * Champ de recherche de produits, commun à la barre du haut, à la recherche
 * plein écran (mobile) et à la page d'accueil (`hero`, avec bouton visible).
 * `<input>` nu plutôt que `BaseInput` : il porte la sémantique `combobox`
 * (liste d'aperçu pilotée aux flèches, `aria-activedescendant`).
 */
const props = withDefaults(
  defineProps<{
    variant?: 'topbar' | 'overlay' | 'hero'
    autofocus?: boolean
    label?: string
    placeholder?: string
    submitLabel?: string
  }>(),
  { variant: 'topbar', autofocus: false, label: '', placeholder: '', submitLabel: '' }
)

const emit = defineEmits<{ submitted: []; dismiss: [] }>()

const { t, locale } = useI18n()
const { term, liveGrid, preview, onInput, submit, catalogueUrl } = useGlobalSearch(
  props.variant === 'overlay'
)

const inputId = useId()
const listId = useId()
const form = ref<HTMLFormElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const focused = ref(false)
const dismissed = ref(false)
const activeIndex = ref(-1)

const panelOpen = computed(
  () => focused.value && !dismissed.value && !liveGrid.value && preview.status.value !== 'idle'
)
const activeProduct = computed(() =>
  panelOpen.value ? preview.products.value[activeIndex.value] : undefined
)

watch(preview.products, () => (activeIndex.value = -1))
onMounted(() => props.autofocus && input.value?.focus())

function onType(event: Event) {
  dismissed.value = false
  onInput((event.target as HTMLInputElement).value)
}

function move(delta: 1 | -1) {
  if (!panelOpen.value) return
  activeIndex.value = nextActiveIndex(activeIndex.value, delta, preview.products.value.length)
}

/** Entrée : ouvre le produit surligné, sinon lance la recherche dans le catalogue. */
function onSubmit() {
  const product = activeProduct.value
  dismissed.value = true
  if (product) router.get(urlFor('products.show', { locale: locale.value, slug: product.slug }))
  else submit()
  emit('submitted')
}

/** Échap : referme d'abord l'aperçu ; déjà fermé, prévient le parent (plein écran). */
function onEscape() {
  if (!panelOpen.value) return emit('dismiss')
  dismissed.value = true
}

function onFocusOut(event: FocusEvent) {
  if (!form.value?.contains(event.relatedTarget as Node | null)) focused.value = false
}

function onClear() {
  onInput('')
  preview.clear()
  input.value?.focus()
}
</script>

<template>
  <form
    ref="form"
    role="search"
    class="relative w-full"
    :class="variant === 'hero' ? 'flex flex-col gap-3 sm:flex-row' : ''"
    @submit.prevent="onSubmit"
    @focusin="focused = true"
    @focusout="onFocusOut"
  >
    <label class="sr-only" :for="inputId">{{ label || t('common.search.label') }}</label>
    <div class="relative flex flex-1 items-center">
      <Search
        :size="18"
        class="pointer-events-none absolute left-3.5 text-text-muted"
        aria-hidden="true"
      />
      <input
        :id="inputId"
        ref="input"
        :value="term"
        type="text"
        role="combobox"
        inputmode="search"
        enterkeyhint="search"
        autocomplete="off"
        aria-autocomplete="list"
        :aria-expanded="panelOpen"
        :aria-controls="panelOpen ? listId : undefined"
        :aria-activedescendant="activeProduct ? `${listId}-option-${activeIndex}` : undefined"
        :placeholder="placeholder || t('common.search.placeholder')"
        class="field-control rounded-pill px-10"
        :class="variant === 'hero' ? 'h-13' : 'h-10'"
        @input="onType"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.esc="onEscape"
      />
      <button
        v-if="term"
        type="button"
        :aria-label="t('common.search.clear')"
        :title="t('common.search.clear')"
        class="absolute right-2 inline-flex size-7 cursor-pointer items-center justify-center rounded-pill text-text-muted hover:bg-ink-100 hover:text-text-primary"
        @click="onClear"
      >
        <X :size="16" aria-hidden="true" />
      </button>
    </div>

    <button
      v-if="variant === 'hero'"
      type="submit"
      class="font-heading cursor-pointer rounded-pill bg-indigo-500 px-7 py-3.5 text-body-md font-semibold text-white hover:bg-indigo-600"
    >
      {{ submitLabel || t('common.search.submit') }}
    </button>

    <SearchPreviewPanel
      v-if="panelOpen"
      :list-id="listId"
      :status="preview.status.value"
      :products="preview.products.value"
      :total="preview.total.value"
      :term="term"
      :active-index="activeIndex"
      :all-results-url="catalogueUrl()"
      :inline="variant === 'overlay'"
      class="text-left"
      @activate="activeIndex = $event"
    />
  </form>
</template>
