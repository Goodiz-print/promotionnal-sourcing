<script setup lang="ts">
import { BookLock } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import BaseBadge from '~/components/base/base_badge.vue'
import type { CatalogueManager } from '#shared/types/attribute'

/**
 * Signale une ligne du catalogue gérée par le référentiel versionné (`spec`) :
 * elle est réécrite à chaque déploiement. Rien n'est rendu pour une ligne `admin`.
 */
defineProps<{ managedBy: CatalogueManager }>()

const { t } = useI18n()
</script>

<template>
  <BaseBadge
    v-if="managedBy === 'spec'"
    tone="info"
    :title="t('attributes.managedBy.hint')"
    data-testid="managed-by-badge"
  >
    <BookLock :size="12" aria-hidden="true" />
    {{ t('attributes.managedBy.badge') }}
  </BaseBadge>
</template>
