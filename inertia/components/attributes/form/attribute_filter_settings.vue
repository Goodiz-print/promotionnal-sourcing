<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/i18n'
import { isListAttribute } from '#shared/helpers/attribute_settings'
import { ATTRIBUTE_FILTER_MODES, type AttributeFilterMode } from '#shared/types/attribute'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import BaseField from '~/components/base/base_field.vue'
import BaseSection from '~/components/base/base_section.vue'
import BaseSelect from '~/components/base/base_select.vue'

/**
 * Réglages de filtre d'un attribut (ADR 0009) : liste multiple, mode ET / OU,
 * axe de déclinaison. « Liste multiple » et le mode de filtre sont réservés aux
 * listes de valeurs : pour un autre type ils sont désactivés, avec la raison.
 */
const props = defineProps<{
  /** Type de l'attribut (figé à l'édition, choisi dans le formulaire à la création). */
  type: string
  errors: Record<string, string | undefined>
}>()

const isMultiple = defineModel<boolean>('isMultiple', { required: true })
const filterMode = defineModel<AttributeFilterMode>('filterMode', { required: true })
const isVariantAxis = defineModel<boolean>('isVariantAxis', { required: true })

const { t } = useI18n()

const isList = computed(() => isListAttribute(props.type))

const multipleHint = computed(() =>
  isList.value ? t('attributes.fields.isMultipleHint') : t('attributes.fields.listOnlyHint')
)
const filterModeHint = computed(() =>
  isList.value ? t('attributes.fields.filterModeHint') : t('attributes.fields.listOnlyHint')
)
</script>

<template>
  <BaseSection
    as="fieldset"
    :title="t('attributes.form.filter')"
    :description="t('attributes.form.filterDescription')"
  >
    <div class="grid gap-5 sm:grid-cols-2">
      <BaseField html-for="isMultiple" :error="errors.isMultiple">
        <BaseCheckbox
          id="isMultiple"
          v-model="isMultiple"
          :label="t('attributes.fields.isMultiple')"
          :description="multipleHint"
          :disabled="!isList"
        />
      </BaseField>
      <BaseSelect
        id="filterMode"
        v-model="filterMode"
        :label="t('attributes.fields.filterMode')"
        :hint="filterModeHint"
        :error="errors.filterMode"
        :disabled="!isList"
      >
        <option v-for="mode in ATTRIBUTE_FILTER_MODES" :key="mode" :value="mode">
          {{ t(`attributes.filterModes.${mode}`) }}
        </option>
      </BaseSelect>
      <BaseCheckbox
        id="isVariantAxis"
        v-model="isVariantAxis"
        :label="t('attributes.fields.isVariantAxis')"
        :description="t('attributes.fields.isVariantAxisHint')"
      />
    </div>
  </BaseSection>
</template>
