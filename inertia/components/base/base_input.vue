<script setup lang="ts" generic="T extends string | number | null">
import { computed, ref, useSlots } from 'vue'
import { Eye, EyeOff } from 'lucide-vue-next'
import BaseField from '~/components/base/base_field.vue'
import { useI18n } from '~/i18n'

/**
 * Champ texte / nombre / e-mail… du design system. Les slots `prefix` et `suffix`
 * accueillent une icône ou une unité à l'intérieur du cadre. Un champ
 * `type="password"` porte un bouton œil qui affiche ou masque la saisie.
 */
const props = withDefaults(
  defineProps<{
    id: string
    modelValue: T
    label?: string
    type?: 'text' | 'number' | 'email' | 'password' | 'date' | 'url' | 'tel' | 'search'
    error?: string
    hint?: string
    required?: boolean
    disabled?: boolean
    min?: number | string
    max?: number | string
    step?: number | string
    placeholder?: string
    autocomplete?: string
  }>(),
  {
    type: 'text',
    label: '',
    error: '',
    hint: '',
    required: false,
    disabled: false,
    min: undefined,
    max: undefined,
    step: undefined,
    placeholder: '',
    autocomplete: '',
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: T]
}>()

const slots = useSlots()
const { t } = useI18n()

const isPassword = computed(() => props.type === 'password')
const passwordRevealed = ref(false)
const inputType = computed(() => (passwordRevealed.value ? 'text' : props.type))
const hasSuffix = computed(() => Boolean(slots.suffix) || isPassword.value)
const toggleLabel = computed(() =>
  t(passwordRevealed.value ? 'common.passwordVisibility.hide' : 'common.passwordVisibility.show')
)

function togglePasswordVisibility() {
  passwordRevealed.value = !passwordRevealed.value
}

// Dépend de `props.type` : reste dans le composant.
function parseValue(value: string): string | number | null {
  if (props.type !== 'number') return value
  return value === '' ? null : Number(value)
}

function onInput(event: Event) {
  emit('update:modelValue', parseValue((event.target as HTMLInputElement).value) as T)
}
</script>

<template>
  <BaseField :label="label" :html-for="id" :error="error" :hint="hint" :required="required">
    <template #default="{ errorId, hintId }">
      <div class="relative flex items-center">
        <span
          v-if="slots.prefix"
          class="pointer-events-none absolute left-3.5 flex items-center text-text-muted"
        >
          <slot name="prefix" />
        </span>
        <input
          :id="id"
          :type="inputType"
          :value="modelValue"
          :min="min"
          :max="max"
          :step="step"
          :placeholder="placeholder"
          :autocomplete="autocomplete"
          :disabled="disabled"
          :required="required"
          :aria-invalid="error ? 'true' : undefined"
          :aria-describedby="error ? errorId : hint ? hintId : undefined"
          :data-invalid="error ? 'true' : undefined"
          class="field-control h-11"
          :class="[slots.prefix ? 'pl-10' : '', hasSuffix ? 'pr-10' : '']"
          @input="onInput"
        />
        <button
          v-if="isPassword"
          type="button"
          :aria-label="toggleLabel"
          :title="toggleLabel"
          :aria-controls="id"
          :disabled="disabled"
          data-test="password-toggle"
          class="absolute right-1 inline-flex size-9 cursor-pointer items-center justify-center rounded-md text-text-muted transition-colors duration-150 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:pointer-events-none disabled:opacity-50"
          @click="togglePasswordVisibility"
        >
          <EyeOff v-if="passwordRevealed" :size="16" aria-hidden="true" />
          <Eye v-else :size="16" aria-hidden="true" />
        </button>
        <span
          v-else-if="slots.suffix"
          class="pointer-events-none absolute right-3.5 flex items-center text-text-muted"
        >
          <slot name="suffix" />
        </span>
      </div>
    </template>
  </BaseField>
</template>
