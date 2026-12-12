<script setup lang="ts">
/**
 * Bouton radio en ligne du design system (pendant de `BaseCheckbox`) : un choix
 * parmi plusieurs dans une liste compacte. Les radios d'un même groupe partagent
 * `name` ; le libellé vient de `label` ou du slot. Pour des cartes radio avec
 * description, utiliser `BaseRadioGroup`.
 */
withDefaults(
  defineProps<{
    id: string
    name: string
    checked: boolean
    label?: string
    disabled?: boolean
  }>(),
  { label: '', disabled: false }
)

defineEmits<{ select: [] }>()
</script>

<template>
  <label
    :for="id"
    class="flex cursor-pointer items-start gap-2.5 text-body-sm text-text-primary"
    :class="disabled ? 'cursor-not-allowed opacity-50' : ''"
  >
    <input
      :id="id"
      type="radio"
      :name="name"
      :checked="checked"
      :disabled="disabled"
      class="mt-0.5 size-4 shrink-0 cursor-pointer border-input accent-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
      @change="$emit('select')"
    />
    <span class="flex flex-col">
      <span v-if="label">{{ label }}</span>
      <slot />
    </span>
  </label>
</template>
