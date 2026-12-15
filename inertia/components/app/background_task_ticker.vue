<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import BaseIconButton from '~/components/base/base_icon_button.vue'
import BackgroundTaskItem from '~/components/app/background_task_item.vue'
import { useBackgroundTasks } from '~/composables/use_background_tasks'
import { useTickerRotation } from '~/composables/use_ticker_rotation'

/**
 * Bandeau des tâches de fond de l'utilisateur (équipe du back-office), sous la
 * topbar : une tâche à la fois, en fondu, rotation en pause au survol et au
 * focus. Rien n'est rendu sans tâche.
 */
const { t } = useI18n()
const { tasks } = useBackgroundTasks()
const { index, hovered, focused, previous, next } = useTickerRotation(() => tasks.value.length)

const current = computed(() => tasks.value[index.value])
const several = computed(() => tasks.value.length > 1)
</script>

<template>
  <section
    v-if="current"
    class="border-t border-hairline bg-sunken"
    data-testid="background-task-ticker"
    :aria-label="t('admin.backgroundTasks.region')"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="focused = false"
  >
    <div class="flex min-h-11 items-center gap-3 px-4 py-1 md:px-8">
      <div class="min-w-0 flex-1" aria-live="polite">
        <Transition
          mode="out-in"
          enter-active-class="transition-opacity duration-200 ease-out motion-reduce:transition-none"
          enter-from-class="opacity-0"
          leave-active-class="transition-opacity duration-150 ease-out motion-reduce:transition-none"
          leave-to-class="opacity-0"
        >
          <BackgroundTaskItem :key="current.id" :task="current" />
        </Transition>
      </div>
      <div v-if="several" class="flex shrink-0 items-center gap-1">
        <BaseIconButton
          :label="t('admin.backgroundTasks.previous')"
          data-testid="background-task-previous"
          @click="previous"
        >
          <ChevronLeft :size="16" aria-hidden="true" />
        </BaseIconButton>
        <span
          class="text-tabular text-caption text-text-muted"
          data-testid="background-task-counter"
        >
          {{ t('admin.backgroundTasks.counter', { index: index + 1, count: tasks.length }) }}
        </span>
        <BaseIconButton
          :label="t('admin.backgroundTasks.next')"
          data-testid="background-task-next"
          @click="next"
        >
          <ChevronRight :size="16" aria-hidden="true" />
        </BaseIconButton>
      </div>
    </div>
  </section>
</template>
