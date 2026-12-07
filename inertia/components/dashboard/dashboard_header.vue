<script setup lang="ts">
import { computed, ref } from 'vue'
import { LayoutDashboard, SlidersHorizontal } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import BaseButton from '~/components/base/base_button.vue'
import BaseEmptyState from '~/components/base/base_empty_state.vue'
import BasePageHeader from '~/components/base/base_page_header.vue'
import DashboardCustomizer from '~/components/dashboard/dashboard_customizer.vue'
import type { DashboardWidgetState } from '#shared/types/dashboard'
import { ICON_SIZE } from '~/types/ui'

/**
 * En-tête d'un tableau de bord personnalisable : titre, bouton
 * « Personnaliser » et, une fois ouvert, le panneau de réglage des widgets.
 * Quand l'utilisateur a tout masqué, un état vide l'invite à en réafficher.
 */
const props = defineProps<{
  title: string
  description: string
  widgets: DashboardWidgetState[]
  route: 'dashboard.widgets.update' | 'admin.dashboard.widgets.update'
}>()

const { t } = useI18n()
const customizing = ref(false)
const allHidden = computed(
  () => props.widgets.length > 0 && props.widgets.every((widget) => !widget.visible)
)
</script>

<template>
  <BasePageHeader :title="title" :description="description">
    <template v-if="widgets.length > 0" #actions>
      <BaseButton
        variant="secondary"
        data-testid="dashboard-customize"
        :aria-expanded="customizing"
        @click="customizing = !customizing"
      >
        <template #icon><SlidersHorizontal :size="ICON_SIZE" aria-hidden="true" /></template>
        {{ t('dashboard.widgets.customize') }}
      </BaseButton>
    </template>
  </BasePageHeader>

  <DashboardCustomizer
    v-if="customizing"
    :widgets="widgets"
    :route="route"
    @close="customizing = false"
  />

  <BaseEmptyState
    v-else-if="allHidden"
    data-testid="dashboard-empty"
    :icon="LayoutDashboard"
    :title="t('dashboard.widgets.empty.title')"
    :description="t('dashboard.widgets.empty.description')"
  />
</template>
