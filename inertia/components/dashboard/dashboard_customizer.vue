<script setup lang="ts">
import { computed } from 'vue'
import { useForm } from '@inertiajs/vue3'
import { ChevronDown, ChevronUp } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import { urlFor } from '~/client'
import BaseButton from '~/components/base/base_button.vue'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import BaseIconButton from '~/components/base/base_icon_button.vue'
import BaseSection from '~/components/base/base_section.vue'
import { moveWidget } from '#shared/helpers/dashboard_widgets'
import { arrayFieldError } from '#shared/helpers/form_errors'
import type { DashboardWidgetState } from '#shared/types/dashboard'
import { ICON_SIZE } from '~/types/ui'

/**
 * Panneau « Personnaliser » d'un tableau de bord : une ligne par widget
 * (case d'affichage, boutons monter / descendre). Le brouillon n'est envoyé
 * qu'à l'enregistrement ; le serveur renvoie ensuite la page avec la nouvelle
 * disposition.
 */
const props = defineProps<{
  widgets: DashboardWidgetState[]
  route: 'dashboard.widgets.update' | 'admin.dashboard.widgets.update'
}>()

const emit = defineEmits<{ close: [] }>()

const { t, locale } = useI18n()
const form = useForm({ widgets: props.widgets.map((widget) => ({ ...widget })) })

/** Erreur de la liste ou, à défaut, d'un de ses widgets (`widgets.0.key`…). */
const error = computed(() => arrayFieldError(form.errors, 'widgets'))

function move(index: number, delta: number) {
  form.widgets = moveWidget(form.widgets, index, delta)
}

function submit() {
  form.put(urlFor(props.route, { locale: locale.value }), {
    preserveScroll: true,
    onSuccess: () => emit('close'),
  })
}
</script>

<template>
  <BaseSection
    data-testid="dashboard-customizer"
    :title="t('dashboard.widgets.title')"
    :description="t('dashboard.widgets.description')"
  >
    <form class="flex flex-col gap-4" @submit.prevent="submit">
      <ul class="flex flex-col divide-y divide-hairline">
        <li
          v-for="(widget, index) in form.widgets"
          :key="widget.key"
          class="flex items-center justify-between gap-3 py-2"
        >
          <BaseCheckbox
            :id="`widget-${widget.key}`"
            v-model="widget.visible"
            :label="t(`dashboard.widgets.labels.${widget.key}`)"
          />
          <div class="flex items-center gap-1">
            <BaseIconButton
              :label="t('dashboard.widgets.moveUp')"
              :disabled="index === 0"
              :data-testid="`widget-up-${widget.key}`"
              @click="move(index, -1)"
            >
              <ChevronUp :size="ICON_SIZE" aria-hidden="true" />
            </BaseIconButton>
            <BaseIconButton
              :label="t('dashboard.widgets.moveDown')"
              :disabled="index === form.widgets.length - 1"
              :data-testid="`widget-down-${widget.key}`"
              @click="move(index, 1)"
            >
              <ChevronDown :size="ICON_SIZE" aria-hidden="true" />
            </BaseIconButton>
          </div>
        </li>
      </ul>
      <p v-if="error" class="text-body-sm text-danger" data-testid="dashboard-customizer-error">
        {{ error }}
      </p>
      <div class="flex flex-wrap gap-3">
        <BaseButton type="submit" :loading="form.processing">
          {{ t('dashboard.widgets.save') }}
        </BaseButton>
        <BaseButton variant="ghost" @click="emit('close')">
          {{ t('dashboard.widgets.cancel') }}
        </BaseButton>
      </div>
    </form>
  </BaseSection>
</template>
