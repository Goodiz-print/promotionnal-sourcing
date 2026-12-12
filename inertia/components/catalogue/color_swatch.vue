<script setup lang="ts">
import { Check } from 'lucide-vue-next'

/**
 * Pastille de couleur cochable : une case à cocher dont le visuel est un disque
 * de la couleur (`hex`). Le nom de la couleur est porté par la case
 * (`aria-label`) et l'infobulle. Sans code couleur, le nom s'affiche en clair.
 */
defineProps<{
  id: string
  label: string
  hex: string | null
  checked: boolean
  // Compteur ajouté à l'infobulle ; `null` = pas de compteur.
  count: number | null
}>()

defineEmits<{ toggle: [checked: boolean] }>()
</script>

<template>
  <label
    :for="id"
    class="relative inline-flex cursor-pointer items-center justify-center"
    :title="count === null ? label : `${label} (${count})`"
  >
    <input
      :id="id"
      type="checkbox"
      :checked="checked"
      :aria-label="label"
      class="peer absolute inset-0 size-full cursor-pointer opacity-0"
      @change="$emit('toggle', ($event.target as HTMLInputElement).checked)"
    />
    <span
      v-if="hex"
      class="flex size-7 items-center justify-center rounded-full border border-input outline-offset-2 outline-indigo-500 peer-checked:outline-2 peer-focus-visible:outline-2"
      :style="{ backgroundColor: hex }"
      aria-hidden="true"
    >
      <Check
        v-if="checked"
        class="size-4 rounded-full bg-card p-0.5 text-text-primary"
        aria-hidden="true"
      />
    </span>
    <span
      v-else
      class="rounded-pill border border-input px-2.5 py-0.5 text-caption text-text-primary outline-offset-2 outline-indigo-500 peer-checked:bg-brand-subtle peer-checked:font-semibold peer-checked:text-indigo-600 peer-focus-visible:outline-2"
      aria-hidden="true"
    >
      {{ label }}
    </span>
  </label>
</template>
