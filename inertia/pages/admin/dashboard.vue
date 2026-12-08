<script setup lang="ts">
import { computed } from 'vue'
import { Head, router } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import { urlFor } from '~/client'
import { useI18n } from '~/i18n'
import DashboardCounters from '~/components/admin/dashboard_counters.vue'
import KpiOverview from '~/components/admin/kpi_overview.vue'
import KpiPeriodFilter from '~/components/admin/kpi_period_filter.vue'
import HealthSummary from '~/components/admin/health/health_summary.vue'
import QueueHealth from '~/components/admin/queue/queue_health.vue'
import BaseAlert from '~/components/base/base_alert.vue'
import ProductQualityAlert from '~/components/products/product_quality_alert.vue'
import { usePlatformPermissions } from '~/composables/use_platform_permissions'
import DashboardHeader from '~/components/dashboard/dashboard_header.vue'
import { visibleWidgetKeys } from '#shared/helpers/dashboard_widgets'
import type { AdminDashboardStats } from '#shared/types/admin'
import type { AdminKpiFilters, AdminKpiReport } from '#shared/types/admin_kpi'
import type { PlatformHealthSummary } from '#shared/types/admin_health'
import type { DashboardWidgetState } from '#shared/types/dashboard'
import type { QueueHealthReport } from '#shared/types/health'

const props = defineProps<{
  /** Disposition des widgets de l'utilisateur (ordre et visibilité). */
  widgets: DashboardWidgetState[]
  /** `null` quand le widget « compteurs » est masqué. */
  stats: AdminDashboardStats | null
  /** `null` sans le droit `monitoring.view` ou quand le widget KPI est masqué (défaut). */
  kpis: AdminKpiReport | null
  filters: AdminKpiFilters | null
  /** Santé de la queue : `null` sans le droit `queue.manage` ou widget masqué. */
  queue?: QueueHealthReport | null
  /** Derniers états de la surveillance : `null` sans le droit `ops.manage` ou widget masqué. */
  platform?: PlatformHealthSummary | null
  /** Recherche inerte (pas de `MEILISEARCH_HOST`) et droit `search.manage` : alerte. */
  searchDisabled?: boolean
}>()

const { t, locale } = useI18n()
const { can } = usePlatformPermissions()

/** Liste admin des produits publiés filtrée sur un manque (alertes qualité). */
function productsHref(quality: 'missing_image' | 'missing_translation'): string {
  const url = urlFor('admin.products.index', { locale: locale.value })
  return `${url}?visibility=published&quality=${quality}`
}

const visible = computed(() => visibleWidgetKeys(props.widgets))

function visit(filters: AdminKpiFilters) {
  router.get(urlFor('admin.dashboard', { locale: locale.value }), filters, {
    preserveState: true,
    preserveScroll: true,
    only: ['kpis', 'filters'],
  })
}
</script>

<template>
  <Head :title="t('admin.dashboard.title')" />

  <div class="flex flex-col gap-8">
    <DashboardHeader
      :title="t('admin.dashboard.title')"
      :description="t('admin.dashboard.subtitle')"
      :widgets="widgets"
      route="admin.dashboard.widgets.update"
    />

    <BaseAlert v-if="searchDisabled" tone="warning">
      {{ t('admin.search.dashboardAlert') }}
      <Link :href="urlFor('admin.search.index', { locale })" class="ml-2 font-semibold underline">
        {{ t('admin.search.dashboardLink') }}
      </Link>
    </BaseAlert>

    <ProductQualityAlert
      v-if="stats && can('products.view')"
      :counts="{
        missingImage: stats.productsMissingImage,
        missingTranslation: stats.productsMissingTranslation,
        total: stats.productsMissingImage + stats.productsMissingTranslation,
      }"
      scope="platform"
      :image-href="productsHref('missing_image')"
      :translation-href="productsHref('missing_translation')"
    />

    <template v-for="key in visible" :key="key">
      <DashboardCounters v-if="key === 'counters' && stats" :stats="stats" />
      <HealthSummary v-else-if="key === 'platformHealth' && platform" :summary="platform" />
      <QueueHealth v-else-if="key === 'queueHealth' && queue" :health="queue" linked />
      <div v-else-if="key === 'kpis' && kpis && filters" class="flex flex-col gap-8">
        <KpiPeriodFilter :filters="filters" @change="visit" />
        <KpiOverview :report="kpis" />
      </div>
    </template>
  </div>
</template>
