<script setup lang="ts">
import { computed } from 'vue'
import { CalendarClock } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import BaseBadge from '~/components/base/base_badge.vue'
import { formatShortDate, platformDay } from '#shared/helpers/date'
import { priceValidityStatus } from '#shared/helpers/price_validity'
import type { PriceValidityStatus } from '#shared/types/product'
import type { BadgeTone } from '~/types/ui'

/**
 * Validité des prix nets d'une fiche (`priceValidUntil`) : « Prix valables
 * jusqu'au … », puis « Prix expirés » une fois la date passée. Rien sans
 * échéance connue.
 */
const props = defineProps<{ validUntil: string | null }>()

const { t, locale } = useI18n()

const TONES: Record<PriceValidityStatus, BadgeTone> = { valid: 'neutral', expired: 'warning' }

const status = computed(() => priceValidityStatus(props.validUntil, platformDay(new Date())))

const label = computed(() =>
  status.value === 'expired'
    ? t('products.priceValidity.expired')
    : t('products.priceValidity.validUntil', {
        date: formatShortDate(props.validUntil ?? '', locale.value),
      })
)
</script>

<template>
  <BaseBadge v-if="status" :tone="TONES[status]" data-testid="price-validity">
    <span class="inline-flex items-center gap-1">
      <CalendarClock :size="12" aria-hidden="true" />
      {{ label }}
    </span>
  </BaseBadge>
</template>
