<script setup lang="ts">
import { ref } from 'vue'
import { X } from 'lucide-vue-next'
import BaseIconButton from '~/components/base/base_icon_button.vue'
import { useFocusTrap } from '~/composables/use_focus_trap'

/**
 * Tiroir latéral sur mobile, bloc en place dès `lg` : le contenu n'est rendu
 * qu'une fois (pas d'identifiants dupliqués). Sous `lg`, il glisse depuis la
 * droite au-dessus d'un voile ; fermé, il est `invisible` (hors tabulation).
 * Échap, le voile et le bouton de fermeture émettent `close`. Ouvert, le focus
 * y entre et y reste ; fermé, il revient sur le bouton qui l'a ouvert.
 */
const props = defineProps<{
  open: boolean
  title: string
  closeLabel: string
}>()

defineEmits<{ close: [] }>()

const panel = ref<HTMLElement | null>(null)
const { onTab } = useFocusTrap(panel, () => props.open)
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-40 bg-ink-950/40 lg:hidden"
    aria-hidden="true"
    @click="$emit('close')"
  />
  <div
    ref="panel"
    :role="open ? 'dialog' : undefined"
    :aria-modal="open ? 'true' : undefined"
    :aria-label="open ? title : undefined"
    class="fixed inset-y-0 right-0 z-50 flex w-[min(100%,22.5rem)] flex-col gap-4 overflow-y-auto bg-card p-4 shadow-elevation-3 transition-transform duration-200 ease-out lg:visible lg:static lg:z-auto lg:w-auto lg:translate-x-0 lg:bg-transparent lg:p-0 lg:shadow-none"
    :class="open ? 'translate-x-0' : 'invisible translate-x-full'"
    @keydown.esc="$emit('close')"
    @keydown.tab="onTab"
  >
    <div class="flex items-center justify-between gap-3 lg:hidden">
      <p class="text-heading-md">{{ title }}</p>
      <BaseIconButton :label="closeLabel" @click="$emit('close')">
        <X :size="20" aria-hidden="true" />
      </BaseIconButton>
    </div>
    <slot />
  </div>
</template>
