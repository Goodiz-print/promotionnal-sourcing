<script setup lang="ts">
/**
 * Une ligne de l'arbre des catégories : bouton qui choisit la catégorie, avec
 * son compteur (`count` à `null` = pas de compteur). `aria-pressed` porte l'état
 * choisi.
 */
withDefaults(
  defineProps<{
    label: string
    selected: boolean
    count?: number | null
  }>(),
  { count: null }
)

defineEmits<{ select: [] }>()
</script>

<template>
  <button
    type="button"
    class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-body-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
    :class="
      selected
        ? 'bg-brand-subtle font-semibold text-indigo-600'
        : 'text-text-primary hover:bg-sunken'
    "
    :aria-pressed="selected"
    @click="$emit('select')"
  >
    <span class="min-w-0 break-words">{{ label }}</span>
    <span v-if="count !== null" class="text-tabular text-caption text-text-muted">{{ count }}</span>
  </button>
</template>
