<script setup lang="ts">
import { router } from '@inertiajs/vue3'
import { ArrowLeftRight } from 'lucide-vue-next'
import { urlFor } from '~/client'
import { useI18n } from '~/i18n'
import BaseAlert from '~/components/base/base_alert.vue'
import BaseButton from '~/components/base/base_button.vue'
import type { OrganizationSwitchTarget } from '#shared/types/organization'

/**
 * Encart d'un lien qui vise une autre organisation de l'utilisateur (alerte) :
 * propose de basculer dessus. La bascule (`organization.switch`) revient sur
 * la même page, qui s'affiche alors pour l'organisation visée.
 */
const props = defineProps<{ organization: OrganizationSwitchTarget }>()

const { t, locale } = useI18n()

function switchOrganization() {
  router.post(
    urlFor('organization.switch', { locale: locale.value, id: props.organization.id }),
    {},
    { preserveScroll: true }
  )
}
</script>

<template>
  <BaseAlert tone="info" data-testid="organization-switch-notice">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <span>{{ t('organization.switch.otherNotice', { name: organization.name }) }}</span>
      <BaseButton size="sm" variant="secondary" @click="switchOrganization">
        <ArrowLeftRight :size="16" aria-hidden="true" />
        {{ t('organization.switch.action', { name: organization.name }) }}
      </BaseButton>
    </div>
  </BaseAlert>
</template>
