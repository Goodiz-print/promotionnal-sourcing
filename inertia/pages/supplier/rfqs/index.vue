<script setup lang="ts">
import { computed } from 'vue'
import { Head, router } from '@inertiajs/vue3'
import { Link } from '@adonisjs/inertia/vue'
import { EyeOff, Inbox } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import { urlFor } from '~/client'
import { formatShortDate } from '#shared/helpers/date'
import BaseAvatar from '~/components/base/base_avatar.vue'
import BaseEmptyState from '~/components/base/base_empty_state.vue'
import BasePageHeader from '~/components/base/base_page_header.vue'
import BasePagination from '~/components/base/base_pagination.vue'
import BaseTable from '~/components/base/base_table.vue'
import SubscriptionUpsell from '~/components/subscription/subscription_upsell.vue'
import SupplierRfqFilters from '~/components/rfqs/supplier_rfq_filters.vue'
import SupplierRfqStateBadges from '~/components/rfqs/supplier_rfq_state_badges.vue'
import { pageQuery } from '#shared/helpers/pagination'
import type { Paginated } from '#shared/types/pagination'
import type { SupplierRfqFiltersType, SupplierRfqType } from '#shared/types/rfq'
import type { SubscriptionUpsellType } from '#shared/types/subscription'

/**
 * `filters` : statut lisible filtré (#230), porté par l'URL. `upsell` : encart
 * d'abonnement d'un fournisseur non abonné, qui ne voit pas l'agence (#220, #222).
 */
const props = defineProps<{
  rfqs: Paginated<SupplierRfqType>
  filters: SupplierRfqFiltersType
  upsell: SubscriptionUpsellType | null
}>()

const { t, locale } = useI18n()

const items = computed(() => props.rfqs.data)

/** Change de page en conservant le filtre de statut (query string). */
function goToPage(page: number) {
  const query: Record<string, string> = props.filters.status ? { status: props.filters.status } : {}
  router.get(urlFor('supplier.rfqs.index', { locale: locale.value }), pageQuery(query, page), {
    preserveScroll: true,
  })
}

/** Date courte dans la langue de l'interface (lie `formatShortDate` à la locale courante). */
function formatDate(value: string): string {
  return formatShortDate(value, locale.value)
}

/** Deux premières initiales de l'acheteur, pour les organisations sans logo. */
function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('')
}
</script>

<template>
  <Head :title="t('rfq.supplier.index.title')" />

  <div class="flex flex-col gap-8">
    <BasePageHeader
      :title="t('rfq.supplier.index.title')"
      :description="t('rfq.supplier.index.subtitle')"
    />

    <SubscriptionUpsell v-if="upsell && items.length > 0" :upsell="upsell" />

    <SupplierRfqFilters v-if="items.length > 0 || filters.status" :filters="filters" />

    <BaseEmptyState
      v-if="items.length === 0 && filters.status"
      :title="t('rfq.supplier.index.emptyFiltered')"
      :description="t('rfq.supplier.index.emptyFilteredDescription')"
      :icon="Inbox"
    />
    <BaseEmptyState
      v-else-if="items.length === 0"
      :title="t('rfq.supplier.index.empty')"
      :description="t('rfq.supplier.index.emptyDescription')"
      :icon="Inbox"
    />

    <BaseTable v-else :caption="t('rfq.supplier.index.title')">
      <template #head>
        <tr>
          <th scope="col">{{ t('rfq.supplier.index.columns.title') }}</th>
          <th scope="col">{{ t('rfq.supplier.index.columns.buyer') }}</th>
          <th scope="col" class="text-right">{{ t('rfq.supplier.index.columns.items') }}</th>
          <th scope="col">{{ t('rfq.supplier.index.columns.receivedAt') }}</th>
          <th scope="col">{{ t('rfq.supplier.index.columns.deadline') }}</th>
          <th scope="col">{{ t('rfq.supplier.index.columns.status') }}</th>
        </tr>
      </template>

      <tr v-for="rfq in items" :key="rfq.id">
        <td>
          <Link
            route="supplier.rfqs.show"
            :params="{ locale, id: rfq.id }"
            class="font-semibold text-text-primary hover:text-indigo-600"
          >
            {{ rfq.title }}
          </Link>
        </td>
        <td>
          <span
            v-if="rfq.buyerName === null"
            class="inline-flex items-center gap-1.5 text-text-muted"
          >
            <EyeOff :size="14" aria-hidden="true" />
            {{ t('rfq.supplier.anonymousBuyer') }}
          </span>
          <div v-else class="flex items-center gap-2.5">
            <img
              v-if="rfq.buyerLogoUrl"
              :src="rfq.buyerLogoUrl"
              alt=""
              class="size-8 shrink-0 rounded-md bg-sunken object-cover"
            />
            <BaseAvatar v-else :initials="initials(rfq.buyerName)" size="sm" />
            <span class="truncate">{{ rfq.buyerName }}</span>
          </div>
        </td>
        <td class="text-tabular text-right">{{ rfq.itemCount }}</td>
        <td class="text-tabular whitespace-nowrap">
          <template v-if="rfq.sentAt">{{ formatDate(rfq.sentAt) }}</template>
        </td>
        <td class="text-tabular whitespace-nowrap">
          <template v-if="rfq.deadline">{{ formatDate(rfq.deadline) }}</template>
          <span v-else class="text-text-muted">{{ t('rfq.supplier.show.noDeadline') }}</span>
        </td>
        <td>
          <SupplierRfqStateBadges :state="rfq.myState" :late="rfq.myLateReply" />
        </td>
      </tr>
    </BaseTable>

    <BasePagination :meta="rfqs.meta" @change="goToPage" />
  </div>
</template>
