<script setup lang="ts">
import { computed, onMounted, reactive, ref, useId, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import { Search, X } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import { urlFor } from '~/client'
import SearchImageButton from '~/components/search/search_image_button.vue'
import SearchImagePanel from '~/components/search/search_image_panel.vue'
import SearchPreviewPanel from '~/components/search/search_preview_panel.vue'
import SearchSuggestionsPanel from '~/components/search/search_suggestions_panel.vue'
import { useFileDrop } from '~/composables/use_file_drop'
import { useGlobalSearch } from '~/composables/use_global_search'
import { useImageSearch } from '~/composables/use_image_search'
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
const { term, liveGrid, preview, suggestions, onInput, submit, catalogueUrl } = useGlobalSearch(
  props.variant === 'overlay'
)

const inputId = useId()
const listId = useId()
const imagePanelId = useId()
const form = ref<HTMLFormElement | null>(null)
const input = ref<HTMLInputElement | null>(null)
const focused = ref(false)
const dismissed = ref(false)
const activeIndex = ref(-1)
// Recherche par image (pas sur la page d'accueil) : bouton dans le champ, panneau
// sous la barre, dépôt d'une photo sur toute la barre.
const image = reactive(useImageSearch(form))
const imageEnabled = computed(() => props.variant !== 'hero' && image.access !== 'off')
const drop = useFileDrop(image.receive, () => imageEnabled.value)

const panelOpen = computed(
  () => focused.value && !dismissed.value && !liveGrid.value && preview.status.value !== 'idle'
)
// Barre vide : recherches récentes et populaires, à la place de l'aperçu.
const suggestionsOpen = computed(
  () => focused.value && !dismissed.value && !term.value && suggestions.terms.value.length > 0
)
const listOpen = computed(() => panelOpen.value || suggestionsOpen.value)
const optionCount = computed(() =>
  suggestionsOpen.value ? suggestions.terms.value.length : preview.products.value.length
)
const activeProduct = computed(() =>
  panelOpen.value ? preview.products.value[activeIndex.value] : undefined
)
const activeSuggestion = computed(() =>
  suggestionsOpen.value ? suggestions.terms.value[activeIndex.value] : undefined
)

watch([preview.products, suggestionsOpen], () => (activeIndex.value = -1))
// Un seul panneau sous la barre : celui de la photo referme aperçu et suggestions.
watch(
  () => image.open,
  (open) => open && (dismissed.value = true)
)
onMounted(() => props.autofocus && input.value?.focus())

/** Le champ prend le focus : les suggestions sont chargées (une seule fois). */
function onFocusIn() {
  focused.value = true
  suggestions.load()
}

function onType(event: Event) {
  dismissed.value = false
  image.close()
  onInput((event.target as HTMLInputElement).value)
}

function move(delta: 1 | -1) {
  if (!listOpen.value) return
  activeIndex.value = nextActiveIndex(activeIndex.value, delta, optionCount.value)
}

/** Recherche lancée dans le catalogue, depuis le champ ou une suggestion. */
function search(suggestion?: string) {
  if (suggestion !== undefined) onInput(suggestion)
  dismissed.value = true
  submit()
  emit('submitted')
}

/** Entrée : ouvre le produit surligné, sinon cherche la suggestion surlignée ou le terme saisi. */
function onSubmit() {
  const product = activeProduct.value
  if (!product) return search(activeSuggestion.value)
  dismissed.value = true
  router.get(urlFor('products.show', { locale: locale.value, slug: product.slug }))
  emit('submitted')
}

/** Échap : referme d'abord la liste ouverte ; déjà fermée, prévient le parent (plein écran). */
function onEscape() {
  if (image.open) return image.close()
  if (!listOpen.value) return emit('dismiss')
  dismissed.value = true
}

function onFocusOut(event: FocusEvent) {
  if (!form.value?.contains(event.relatedTarget as Node | null)) focused.value = false
}

function onClear() {
  dismissed.value = false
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
    v-on="drop.handlers"
    @submit.prevent="onSubmit"
    @focusin="onFocusIn"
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
        :aria-expanded="listOpen"
        :aria-controls="listOpen ? listId : undefined"
        :aria-activedescendant="
          listOpen && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined
        "
        :placeholder="placeholder || t('common.search.placeholder')"
        class="field-control rounded-pill pl-10"
        :class="[
          variant === 'hero' ? 'h-13' : 'h-10',
          imageEnabled ? 'pr-18' : 'pr-10',
          drop.dragging.value ? 'border-indigo-500 bg-brand-subtle' : '',
        ]"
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
        class="absolute inline-flex size-7 cursor-pointer items-center justify-center rounded-pill text-text-muted hover:bg-ink-100 hover:text-text-primary"
        :class="imageEnabled ? 'right-10' : 'right-2'"
        @click="onClear"
      >
        <X :size="16" aria-hidden="true" />
      </button>
      <SearchImageButton
        v-if="imageEnabled"
        :open="image.open"
        :panel-id="imagePanelId"
        @toggle="image.toggle"
      />
    </div>

    <button
      v-if="variant === 'hero'"
      type="submit"
      class="font-heading cursor-pointer rounded-pill bg-indigo-500 px-7 py-3.5 text-body-md font-semibold text-white hover:bg-indigo-600"
    >
      {{ submitLabel || t('common.search.submit') }}
    </button>

    <SearchImagePanel
      v-if="imageEnabled && image.open && image.access !== 'off'"
      :panel-id="imagePanelId"
      :access="image.access"
      :sending="image.sending"
      :dragging="drop.dragging.value"
      :error="image.error"
      :inline="variant === 'overlay'"
      @files="image.receive"
    />
    <SearchPreviewPanel
      v-else-if="panelOpen"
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
    <SearchSuggestionsPanel
      v-else-if="suggestionsOpen"
      :list-id="listId"
      :recent="suggestions.recent.value"
      :popular="suggestions.popular.value"
      :active-index="activeIndex"
      :clearable="!suggestions.authenticated.value"
      :inline="variant === 'overlay'"
      @activate="activeIndex = $event"
      @pick="search"
      @clear="suggestions.clearRecent"
    />
  </form>
</template>
