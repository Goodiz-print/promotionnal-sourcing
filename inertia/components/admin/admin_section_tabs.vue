<script setup lang="ts">
import { computed } from 'vue'
import BaseTabs from '~/components/base/base_tabs.vue'
import { useAdminTabs } from '~/composables/use_admin_tabs'
import { useI18n } from '~/i18n'

/**
 * Sous-onglets du back-office : les sections de la rubrique de la page courante.
 * Rien n'est affiché hors du back-office ni quand la rubrique n'a qu'une section
 * permise (la sidebar y mène déjà directement).
 */
const { t } = useI18n()
const { activeGroup, inBackOffice } = useAdminTabs()

const tabs = computed(() => {
  if (!inBackOffice.value || !activeGroup.value) return null
  return activeGroup.value.items.length > 1 ? activeGroup.value : null
})
</script>

<template>
  <BaseTabs
    v-if="tabs"
    :items="tabs.items"
    :label="t(`admin.nav.groups.${tabs.key}`)"
    class="mb-6"
  />
</template>
