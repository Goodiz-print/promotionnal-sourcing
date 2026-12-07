<script setup lang="ts">
import { computed } from 'vue'
import { Clock, TrendingUp } from 'lucide-vue-next'
import { useI18n } from '~/i18n'

/**
 * Suggestions montrées à l'ouverture de la barre de recherche vide : recherches
 * récentes puis recherches populaires. Liste `listbox` pilotée au clavier par le
 * champ (`aria-activedescendant`) : les index suivent l'ordre d'affichage,
 * récentes d'abord. `inline` : rendu dans le flux (recherche plein écran).
 *
 * `mousedown` est neutralisé sur le panneau : le champ garde le focus pendant le
 * clic. Sans cela, les navigateurs qui ne donnent pas le focus à un bouton cliqué
 * (Safari, Firefox sur macOS) feraient perdre le focus au formulaire, le panneau
 * se fermerait et le clic n'aboutirait jamais.
 */
const props = defineProps<{
  listId: string
  recent: string[]
  popular: string[]
  activeIndex: number
  /** Les récentes viennent du navigateur : elles peuvent y être effacées. */
  clearable?: boolean
  inline?: boolean
}>()

defineEmits<{ pick: [term: string]; activate: [index: number]; clear: [] }>()

const { t } = useI18n()

const groups = computed(() =>
  [
    { key: 'recent', icon: Clock, terms: props.recent, offset: 0 },
    { key: 'popular', icon: TrendingUp, terms: props.popular, offset: props.recent.length },
  ].filter((group) => group.terms.length > 0)
)
</script>

<template>
  <div
    :id="listId"
    role="listbox"
    data-testid="search-suggestions"
    :aria-label="t('common.search.history.label')"
    class="overflow-hidden bg-card py-2"
    :class="
      inline
        ? 'mt-3'
        : 'absolute inset-x-0 top-full z-40 mt-2 rounded-xl border border-hairline shadow-elevation-3'
    "
    @mousedown.prevent
  >
    <div
      v-for="group in groups"
      :key="group.key"
      role="group"
      :aria-labelledby="`${listId}-${group.key}`"
      :data-testid="`search-suggestions-${group.key}`"
    >
      <div class="flex items-center justify-between gap-2 px-4 py-1.5">
        <p :id="`${listId}-${group.key}`" class="text-caption font-semibold text-text-muted">
          {{ t(`common.search.history.${group.key}`) }}
        </p>
        <button
          v-if="group.key === 'recent' && clearable"
          type="button"
          class="cursor-pointer text-caption font-semibold text-indigo-600 hover:underline"
          @click="$emit('clear')"
        >
          {{ t('common.search.history.clearRecent') }}
        </button>
      </div>
      <button
        v-for="(term, index) in group.terms"
        :id="`${listId}-option-${group.offset + index}`"
        :key="term"
        type="button"
        role="option"
        tabindex="-1"
        :aria-selected="group.offset + index === activeIndex"
        class="flex w-full cursor-pointer items-center gap-3 px-4 py-2 text-left text-body-sm text-text-primary"
        :class="group.offset + index === activeIndex ? 'bg-brand-subtle' : ''"
        @mouseenter="$emit('activate', group.offset + index)"
        @click="$emit('pick', term)"
      >
        <component
          :is="group.icon"
          :size="16"
          class="shrink-0 text-text-muted"
          aria-hidden="true"
        />
        <span class="min-w-0 flex-1 truncate">{{ term }}</span>
      </button>
    </div>
  </div>
</template>
