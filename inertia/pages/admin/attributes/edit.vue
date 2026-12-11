<script setup lang="ts">
import { computed } from 'vue'
import { Head } from '@inertiajs/vue3'
import { useI18n } from '~/i18n'
import { urlFor } from '~/client'
import ManagedByBadge from '~/components/admin/managed_by_badge.vue'
import AttributeForm from '~/components/attributes/form/attribute_form.vue'
import AttributeValuesSection from '~/components/attributes/form/attribute_values_section.vue'
import BaseAlert from '~/components/base/base_alert.vue'
import BasePageHeader from '~/components/base/base_page_header.vue'
import type { AttributeEditType } from '#shared/types/attribute'

defineProps<{ attribute: AttributeEditType }>()

const { t, locale } = useI18n()

const indexUrl = computed(() => urlFor('admin.attributes.index', { locale: locale.value }))
</script>

<template>
  <Head :title="t('attributes.update.title')" />

  <div class="flex w-full flex-col gap-8">
    <BasePageHeader
      :title="t('attributes.update.title')"
      :description="t('attributes.update.subtitle', { slug: attribute.slug })"
      :back-href="indexUrl"
      :back-label="t('attributes.back')"
    >
      <template v-if="attribute.managedBy === 'spec'" #meta>
        <ManagedByBadge :managed-by="attribute.managedBy" />
      </template>
    </BasePageHeader>

    <BaseAlert
      v-if="attribute.managedBy === 'spec'"
      tone="warning"
      data-testid="managed-by-warning"
    >
      {{ t('attributes.managedBy.warning') }}
    </BaseAlert>

    <AttributeForm mode="edit" :attribute="attribute" />

    <AttributeValuesSection v-if="attribute.type === 'enum'" :attribute="attribute" />
  </div>
</template>
