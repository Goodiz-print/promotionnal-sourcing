<script setup lang="ts">
import { computed } from 'vue'
import { Head } from '@inertiajs/vue3'
import { useI18n } from '~/i18n'
import BuyerSummary from '~/components/dashboard/buyer_summary.vue'
import BaseDeferred from '~/components/base/base_deferred.vue'
import DashboardHeader from '~/components/dashboard/dashboard_header.vue'
import SupplierSummary from '~/components/dashboard/supplier_summary.vue'
import { visibleWidgetKeys } from '#shared/helpers/dashboard_widgets'
import type { DashboardType, DashboardWidgetState } from '#shared/types/dashboard'

const props = defineProps<{
  /** Différée (`inertia.defer`) : absente au premier rendu, chargée juste après. */
  dashboard?: DashboardType
  /** Disposition des widgets de l'utilisateur (ordre et visibilité). */
  widgets: DashboardWidgetState[]
}>()

const { t } = useI18n()

const visible = computed(() => visibleWidgetKeys(props.widgets))
</script>

<template>
  <Head :title="t('dashboard.title')" />

  <div class="flex flex-col gap-8">
    <DashboardHeader
      :title="t('dashboard.title')"
      :description="t('dashboard.subtitle')"
      :widgets="widgets"
      route="dashboard.widgets.update"
    />

    <BaseDeferred v-if="visible.length > 0" data="dashboard" skeleton-class="h-64">
      <template v-for="key in visible" :key="key">
        <BuyerSummary v-if="key === 'buyerSummary' && dashboard?.buyer" :buyer="dashboard.buyer" />
        <SupplierSummary
          v-else-if="key === 'supplierSummary' && dashboard?.supplier"
          :supplier="dashboard.supplier"
        />
      </template>
    </BaseDeferred>
  </div>
</template>
