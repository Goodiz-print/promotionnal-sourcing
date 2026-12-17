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
import BaseDeferred from '~/components/base/base_deferred.vue'
import BaseAlert from '~/components/base/base_alert.vue'
import ProductQualityAlert from '~/components/products/product_quality_alert.vue'
import DashboardHeader from '~/components/dashboard/dashboard_header.vue'
import { visibleWidgetKeys } from '#shared/helpers/dashboard_widgets'
import type { AdminDashboardStats } from '#shared/types/admin'
import type { AdminKpiFilters, AdminKpiReport } from '#shared/types/admin_kpi'
import type { PlatformHealthSummary } from '#shared/types/admin_health'
import type { DashboardWidgetState } from '#shared/types/dashboard'
import type { QueueHealthReport } from '#shared/types/health'
import type { ProductQualityFilter } from '#shared/types/product_quality'

const props = defineProps<{
  /** Disposition des widgets de l'utilisateur (ordre et visibilité). */
  widgets: DashboardWidgetState[]
  /** Différée (groupe `counters`) ; `null` quand le widget « compteurs » est masqué. */
  stats?: AdminDashboardStats | null
  /** Différée (groupe `kpis`) ; `null` sans le droit `monitoring.view` ou widget KPI masqué (défaut). */
  kpis?: AdminKpiReport | null
  /** Période des KPI, résolue tout de suite (jamais différée) ; `null` si le widget est masqué. */
  filters: AdminKpiFilters | null
  /** Différée (groupe `health`). Santé de la queue : `null` sans le droit `queue.manage` ou widget masqué. */
  queue?: QueueHealthReport | null
  /** Différée (groupe `health`). Derniers états de la surveillance : `null` sans le droit `ops.manage` ou widget masqué. */
  platform?: PlatformHealthSummary | null
  /** Recherche inerte (pas de `MEILISEARCH_HOST`) et droit `search.manage` : alerte. */
  searchDisabled?: boolean
}>()

const { t, locale } = useI18n()

/** Liste admin des produits publiés filtrée sur un manque (alertes qualité). */
function productsHref(quality: ProductQualityFilter): string {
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
      v-if="stats && stats.productsWithQualityIssues !== null"
      :counts="{
        missingImage: stats.productsMissingImage ?? 0,
        missingTranslation: stats.productsMissingTranslation ?? 0,
        missingRequiredAttribute: stats.productsMissingRequiredAttribute ?? 0,
        missingOrigin: stats.productsMissingOrigin ?? 0,
        total: stats.productsWithQualityIssues,
      }"
      scope="platform"
      :href-for="productsHref"
    />

    <template v-for="key in visible" :key="key">
      <BaseDeferred v-if="key === 'counters'" data="stats">
        <DashboardCounters v-if="stats" :stats="stats" />
      </BaseDeferred>
      <BaseDeferred v-else-if="key === 'platformHealth'" data="platform">
        <HealthSummary v-if="platform" :summary="platform" />
      </BaseDeferred>
      <BaseDeferred v-else-if="key === 'queueHealth'" data="queue">
        <QueueHealth v-if="queue" :health="queue" linked />
      </BaseDeferred>
      <div v-else-if="key === 'kpis' && filters" class="flex flex-col gap-8">
        <KpiPeriodFilter :filters="filters" @change="visit" />
        <BaseDeferred data="kpis" skeleton-class="h-80">
          <KpiOverview v-if="kpis" :report="kpis" />
        </BaseDeferred>
      </div>
    </template>
  </div>
</template>
