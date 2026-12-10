<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { router } from '@inertiajs/vue3'
import { useI18n } from '~/i18n'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import BaseInput from '~/components/base/base_input.vue'
import type { SupplierOptionType } from '#shared/types/rfq'

/**
 * Sélection des destinataires. La liste ne contient que des organisations
 * fournisseuses actives — la même règle que celle appliquée à
 * l'enregistrement, pour ne pas proposer un choix qui serait refusé.
 *
 * Le serveur n'envoie qu'une partie des fournisseurs : la recherche par nom
 * (`?supplierSearch=`, rechargement partiel de `supplierOptions`) atteint les
 * autres. Les fournisseurs déjà cochés restent affichés d'une recherche à
 * l'autre.
 */
const selected = defineModel<number[]>({ required: true })

/**
 * `options` ne contient que des fournisseurs **sélectionnables** : l'écran de
 * détail en retire ceux déjà destinataires plutôt que de les afficher cochés et
 * inertes.
 */
const props = defineProps<{ options: SupplierOptionType[] }>()

const { t } = useI18n()

const DEBOUNCE_MS = 250

const term = ref('')
/** Tout fournisseur déjà vu, pour garder affichés ceux qui sont cochés. */
const known = ref(new Map<number, SupplierOptionType>())
let timer: ReturnType<typeof setTimeout> | undefined

watch(
  () => props.options,
  (options) => options.forEach((option) => known.value.set(option.id, option)),
  { immediate: true }
)

/** Les cochés (même hors recherche), puis les résultats de la recherche. */
const visible = computed(() => {
  const results = new Set(props.options.map((option) => option.id))
  const pinned = selected.value
    .filter((id) => !results.has(id))
    .flatMap((id) => known.value.get(id) ?? [])
  return [...pinned, ...props.options]
})

function search(value: string) {
  term.value = value
  clearTimeout(timer)
  timer = setTimeout(() => {
    // Inertia annule la visite précédente quand une nouvelle démarre.
    router.reload({
      data: { supplierSearch: value.trim() || undefined },
      only: ['supplierOptions'],
      preserveUrl: true,
    })
  }, DEBOUNCE_MS)
}

function toggle(id: number, checked: boolean) {
  selected.value = checked
    ? [...selected.value, id]
    : selected.value.filter((current) => current !== id)
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="flex flex-col gap-3">
    <BaseInput
      id="supplier-search"
      type="search"
      :model-value="term"
      :label="t('rfq.suppliers.searchLabel')"
      :placeholder="t('rfq.suppliers.searchPlaceholder')"
      autocomplete="off"
      @update:model-value="search(String($event ?? ''))"
    />

    <p v-if="visible.length === 0" class="text-body-sm text-text-muted">
      {{ term.trim() ? t('rfq.suppliers.noMatch') : t('rfq.suppliers.empty') }}
    </p>

    <ul v-else class="grid gap-2 sm:grid-cols-2">
      <li
        v-for="option in visible"
        :key="option.id"
        class="rounded-lg border px-3.5 py-2.5 transition-colors duration-150"
        :class="
          selected.includes(option.id)
            ? 'border-indigo-500 bg-brand-subtle'
            : 'border-hairline bg-card hover:border-strong'
        "
      >
        <BaseCheckbox
          :id="`supplier-${option.id}`"
          :model-value="selected.includes(option.id)"
          :label="option.name"
          @update:model-value="toggle(option.id, $event)"
        />
      </li>
    </ul>

    <p class="text-caption text-text-muted">
      {{ t('rfq.suppliers.selected', { count: selected.length }) }}
    </p>
  </div>
</template>
