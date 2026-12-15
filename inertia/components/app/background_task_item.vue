<script setup lang="ts">
import { computed, type Component } from 'vue'
import { CircleAlert, CircleCheck, Loader2, X } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import BaseIconButton from '~/components/base/base_icon_button.vue'
import BaseLinkButton from '~/components/base/base_link_button.vue'
import BaseProgressBar from '~/components/base/base_progress_bar.vue'
import {
  useBackgroundTaskActions,
  useBackgroundTaskLabels,
} from '~/composables/use_background_tasks'
import { formatTaskProgress, isTaskActive } from '#shared/helpers/background_task'
import type { BackgroundTaskStatus, BackgroundTaskView } from '#shared/types/background_task'

/**
 * Une tâche du bandeau : icône d'état, libellé (type + précisions), avancement
 * (barre + « 412 / 1 834 ») tant qu'elle tourne, lien vers son écran ; motif
 * générique et bouton de fermeture sur un échec.
 */
const props = defineProps<{ task: BackgroundTaskView }>()

const STATUS_ICONS: Record<BackgroundTaskStatus, { icon: Component; class: string }> = {
  pending: { icon: Loader2, class: 'text-indigo-500 motion-safe:animate-spin' },
  running: { icon: Loader2, class: 'text-indigo-500 motion-safe:animate-spin' },
  succeeded: { icon: CircleCheck, class: 'text-success' },
  failed: { icon: CircleAlert, class: 'text-danger' },
}

const { t, locale } = useI18n()
const { title, subject } = useBackgroundTaskLabels()
const { dismiss } = useBackgroundTaskActions()

const active = computed(() => isTaskActive(props.task.status))
const status = computed(() => STATUS_ICONS[props.task.status])
const progress = computed(() => formatTaskProgress(props.task, locale.value))
</script>

<template>
  <div
    class="flex min-w-0 items-center gap-3"
    :data-testid="`background-task-${task.id}`"
    :data-status="task.status"
  >
    <component
      :is="status.icon"
      :size="16"
      class="shrink-0"
      :class="status.class"
      aria-hidden="true"
    />
    <p class="flex min-w-0 flex-1 items-baseline gap-2 text-body-sm">
      <span class="shrink-0 font-semibold text-text-primary">{{ title(task) }}</span>
      <span v-if="subject(task)" class="truncate text-text-secondary">{{ subject(task) }}</span>
      <span
        v-if="task.status === 'failed'"
        class="truncate text-danger"
        data-testid="background-task-error"
      >
        {{ t('admin.backgroundTasks.failedReason') }}
      </span>
      <span v-else-if="!active || task.status === 'pending'" class="shrink-0 text-text-muted">
        {{ t(`admin.backgroundTasks.statuses.${task.status}`) }}
      </span>
    </p>
    <template v-if="active">
      <BaseProgressBar
        class="hidden max-w-40 sm:block"
        size="sm"
        :value="task.percent"
        :label="t('admin.backgroundTasks.progressLabel', { label: title(task) })"
      />
      <span
        v-if="progress"
        class="text-tabular shrink-0 text-caption text-text-secondary"
        data-testid="background-task-progress"
      >
        {{ progress }}
      </span>
    </template>
    <BaseLinkButton :href="task.href" variant="link" size="sm" class="shrink-0 text-caption">
      {{ t('admin.backgroundTasks.view') }}
    </BaseLinkButton>
    <BaseIconButton
      v-if="task.status === 'failed'"
      :label="t('admin.backgroundTasks.dismiss')"
      data-testid="background-task-dismiss"
      @click="dismiss(task)"
    >
      <X :size="16" aria-hidden="true" />
    </BaseIconButton>
  </div>
</template>
