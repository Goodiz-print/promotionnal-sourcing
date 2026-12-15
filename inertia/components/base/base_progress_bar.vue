<script setup lang="ts">
import { computed } from 'vue'
import { clampPercent } from '#shared/helpers/progress'

/**
 * Barre d'avancement. `value` en pourcentage (0-100) ; `null` : avancement
 * inconnu, barre indéterminée (segment qui glisse, immobile si l'utilisateur
 * préfère moins d'animations) et pas d'`aria-valuenow`. Le `label` nomme la
 * barre pour les lecteurs d'écran.
 */
const props = withDefaults(
  defineProps<{
    value: number | null
    label: string
    size?: 'sm' | 'md'
  }>(),
  { size: 'md' }
)

const width = computed(() => `${clampPercent(props.value ?? 0)}%`)
</script>

<template>
  <div
    role="progressbar"
    :aria-label="label"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="value === null ? undefined : clampPercent(value)"
    :data-indeterminate="value === null ? 'true' : undefined"
    class="relative w-full overflow-hidden rounded-pill bg-ink-100"
    :class="size === 'sm' ? 'h-1.5' : 'h-2'"
  >
    <div
      v-if="value === null"
      class="progress-indeterminate absolute inset-y-0 left-0 w-1/3 rounded-pill bg-indigo-500 motion-reduce:w-full motion-reduce:opacity-40"
    />
    <div
      v-else
      class="h-full rounded-pill bg-indigo-500 transition-[width] duration-200 ease-out"
      :style="{ width }"
    />
  </div>
</template>
