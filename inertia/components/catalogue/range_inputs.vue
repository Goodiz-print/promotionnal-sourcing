<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from '~/i18n'
import BaseInput from '~/components/base/base_input.vue'
import { normalizeBounds } from '#shared/helpers/catalogue_filter_bar'
import type { NumericBounds } from '#shared/types/catalogue_filters'

/**
 * Intervalle libre : deux champs « min » et « max » (pas de curseur). La saisie
 * est appliquée à la validation du champ (touche Entrée ou sortie du champ),
 * pas à chaque frappe ; un minimum supérieur au maximum les échange. `unit`
 * s'affiche dans chaque champ (« € », « ml »…).
 */
const props = withDefaults(
  defineProps<{
    // Préfixe stable des id des deux champs.
    idPrefix: string
    min: number | null
    max: number | null
    unit?: string
    step?: number | string
  }>(),
  { unit: '', step: 'any' }
)

const emit = defineEmits<{ apply: [bounds: NumericBounds] }>()

const { t } = useI18n()

const min = ref<number | null>(props.min)
const max = ref<number | null>(props.max)
// Dernières bornes connues du parent : Entrée puis sortie du champ valident deux
// fois la même saisie, elle ne doit partir qu'une fois.
const applied = ref<NumericBounds>({ min: props.min, max: props.max })

// Les bornes appliquées par le serveur font foi (retrait d'une pastille, réinitialisation).
watch(
  () => [props.min, props.max] as const,
  ([nextMin, nextMax]) => {
    min.value = nextMin
    max.value = nextMax
    applied.value = { min: nextMin, max: nextMax }
  }
)

function commit() {
  const bounds = normalizeBounds(min.value, max.value)
  min.value = bounds.min
  max.value = bounds.max
  if (bounds.min === applied.value.min && bounds.max === applied.value.max) return
  applied.value = bounds
  emit('apply', bounds)
}
</script>

<template>
  <div class="grid grid-cols-2 gap-2" @change="commit" @keydown.enter="commit">
    <BaseInput
      :id="`${idPrefix}-min`"
      v-model="min"
      type="number"
      min="0"
      :step="step"
      :label="t('products.index.bounds.min')"
    >
      <template v-if="unit" #suffix>{{ unit }}</template>
    </BaseInput>
    <BaseInput
      :id="`${idPrefix}-max`"
      v-model="max"
      type="number"
      min="0"
      :step="step"
      :label="t('products.index.bounds.max')"
    >
      <template v-if="unit" #suffix>{{ unit }}</template>
    </BaseInput>
  </div>
</template>
