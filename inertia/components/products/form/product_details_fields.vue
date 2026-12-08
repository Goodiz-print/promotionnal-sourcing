<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from '~/i18n'
import BaseInput from '~/components/base/base_input.vue'
import BaseSelect from '~/components/base/base_select.vue'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import CountrySelect from '~/components/country_select.vue'
import type { CategoryType } from '#shared/types/category'
import { buildInternalReference } from '#shared/helpers/product_reference'
import { ProductFormKey } from './types'

const props = defineProps<{ categories: CategoryType[]; referencePrefix: string }>()

const form = inject(ProductFormKey)!

const { t } = useI18n()

/** Aperçu de la référence interne, recalculée à chaque saisie. */
const referenceHint = computed(() => {
  const supplierReference = form.supplierReference.trim()
  if (!supplierReference) {
    return t('products.manage.fields.supplierReferenceHint', { prefix: props.referencePrefix })
  }
  return t('products.manage.fields.internalReferencePreview', {
    reference: buildInternalReference(props.referencePrefix, supplierReference),
  })
})

function onCategory(value: string | null) {
  form.categoryId = value ? Number(value) : null
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <BaseInput
      id="supplierReference"
      v-model="form.supplierReference"
      required
      :label="t('products.manage.fields.supplierReference')"
      :hint="referenceHint"
      :error="form.errors.supplierReference"
    />

    <BaseSelect
      id="category"
      :model-value="form.categoryId === null ? '' : String(form.categoryId)"
      :label="t('products.manage.fields.category')"
      :error="form.errors.categoryId"
      @update:model-value="onCategory"
    >
      <option value="">{{ t('products.manage.fields.chooseCategory') }}</option>
      <option v-for="category in categories" :key="category.id" :value="String(category.id)">
        {{ category.name ?? category.slug }}
      </option>
    </BaseSelect>

    <div class="flex flex-col gap-4 sm:flex-row">
      <BaseInput
        id="priceMin"
        v-model="form.priceMin"
        type="number"
        :min="0"
        :label="t('products.manage.fields.priceMin')"
        :error="form.errors.priceMin"
        class="flex-1"
      />
      <BaseInput
        id="priceMax"
        v-model="form.priceMax"
        type="number"
        :min="0"
        :label="t('products.manage.fields.priceMax')"
        :error="form.errors.priceMax"
        class="flex-1"
      />
      <BaseInput
        id="currency"
        v-model="form.currency"
        type="text"
        :label="t('products.manage.fields.currency')"
        :error="form.errors.currency"
        class="sm:w-24"
      />
    </div>

    <div class="flex flex-col gap-4 sm:flex-row">
      <BaseInput
        id="minQuantity"
        v-model="form.minQuantity"
        type="number"
        :min="0"
        :label="t('products.manage.fields.minQuantity')"
        :error="form.errors.minQuantity"
        class="flex-1"
      />
      <CountrySelect
        id="originCountry"
        :model-value="form.originCountry"
        :label="t('products.manage.fields.originCountry')"
        :error="form.errors.originCountry"
        class="flex-1"
        @update:model-value="form.originCountry = $event ?? ''"
      />
    </div>

    <div class="flex flex-col gap-2">
      <BaseCheckbox
        id="madeInEurope"
        v-model="form.madeInEurope"
        :label="t('products.manage.fields.madeInEurope')"
      />
      <BaseCheckbox
        id="isActive"
        v-model="form.isActive"
        :label="t('products.manage.fields.isActive')"
      />
    </div>
  </div>
</template>
