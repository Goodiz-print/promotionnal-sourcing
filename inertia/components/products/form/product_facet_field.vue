<script setup lang="ts">
import { computed, inject } from 'vue'
import { useI18n } from '~/i18n'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import BaseInput from '~/components/base/base_input.vue'
import BaseSelect from '~/components/base/base_select.vue'
import { upsertScalarAttribute } from '#shared/helpers/product_attributes'
import type { CategoryAttributeType } from '#shared/types/category'
import { ProductFormKey } from './types'

/**
 * Un attribut de la catégorie, saisi selon son type : liste (cases à cocher
 * ou liste simple), nombre avec son unité, oui / non / non renseigné, texte.
 */
const props = defineProps<{ facet: CategoryAttributeType }>()

const form = inject(ProductFormKey)!
const { t } = useI18n()

const hint = computed(() =>
  props.facet.isRequiredForPublication ? t('products.manage.facetRequired') : undefined
)

const scalar = computed(() =>
  form.attributeScalars.find((entry) => entry.attributeId === props.facet.attributeId)
)

const selectedValueIds = computed(() =>
  props.facet.values.map((value) => value.id).filter((id) => form.attributeValueIds.includes(id))
)

function setListValues(valueIds: number[]) {
  const others = form.attributeValueIds.filter(
    (id) => !props.facet.values.some((value) => value.id === id)
  )
  form.attributeValueIds = [...others, ...valueIds]
}

function toggleValue(valueId: number, checked: boolean) {
  if (props.facet.isMultiple) {
    setListValues(
      checked
        ? [...selectedValueIds.value, valueId]
        : selectedValueIds.value.filter((id) => id !== valueId)
    )
    return
  }
  setListValues(checked ? [valueId] : [])
}

function setSingleValue(valueId: number | null) {
  setListValues(valueId === null ? [] : [valueId])
}

function setNumber(raw: number | string | null) {
  const value = raw === null || raw === '' ? null : Number(raw)
  form.attributeScalars = upsertScalarAttribute(form.attributeScalars, props.facet.attributeId, {
    valueNumber: Number.isFinite(value) ? value : null,
  })
}

function setText(raw: string | number | null) {
  form.attributeScalars = upsertScalarAttribute(form.attributeScalars, props.facet.attributeId, {
    valueString: raw === null || raw === '' ? null : String(raw),
  })
}

const BOOLEAN_STATES = ['unknown', 'yes', 'no'] as const
type BooleanState = (typeof BOOLEAN_STATES)[number]

const booleanState = computed<BooleanState>(() => {
  const value = scalar.value?.valueBoolean ?? null
  if (value === null) return 'unknown'
  return value ? 'yes' : 'no'
})

function setBoolean(state: BooleanState) {
  const valueBoolean = state === 'unknown' ? null : state === 'yes'
  form.attributeScalars = upsertScalarAttribute(form.attributeScalars, props.facet.attributeId, {
    valueBoolean,
  })
}

const BOOLEAN_LABEL: Record<BooleanState, string> = {
  unknown: t('products.manage.facetUnknown'),
  yes: t('products.manage.facetYes'),
  no: t('products.manage.facetNo'),
}
</script>

<template>
  <fieldset v-if="facet.type === 'enum' && facet.isMultiple" class="flex flex-col gap-2">
    <legend class="text-body-sm font-semibold text-text-primary">
      {{ facet.name ?? facet.slug }}
    </legend>
    <BaseCheckbox
      v-for="value in facet.values"
      :id="`facet-${value.id}`"
      :key="value.id"
      :model-value="selectedValueIds.includes(value.id)"
      :label="value.label ?? value.value"
      @update:model-value="(checked) => toggleValue(value.id, checked)"
    />
  </fieldset>

  <BaseSelect
    v-else-if="facet.type === 'enum'"
    :id="`facet-${facet.attributeId}`"
    :model-value="selectedValueIds[0] ?? null"
    :label="facet.name ?? facet.slug"
    :hint="hint"
    @update:model-value="(value) => setSingleValue(value as number | null)"
  >
    <option :value="null">{{ t('products.manage.facetUnknown') }}</option>
    <option v-for="value in facet.values" :key="value.id" :value="value.id">
      {{ value.label ?? value.value }}
    </option>
  </BaseSelect>

  <BaseInput
    v-else-if="facet.type === 'number'"
    :id="`facet-${facet.attributeId}`"
    type="number"
    min="0"
    step="any"
    :model-value="scalar?.valueNumber ?? null"
    :label="facet.name ?? facet.slug"
    :hint="hint"
    @update:model-value="setNumber"
  >
    <template v-if="facet.unit" #suffix>{{ facet.unit }}</template>
  </BaseInput>

  <BaseSelect
    v-else-if="facet.type === 'boolean'"
    :id="`facet-${facet.attributeId}`"
    :model-value="booleanState"
    :label="facet.name ?? facet.slug"
    :hint="hint"
    @update:model-value="(state) => setBoolean(state as BooleanState)"
  >
    <option v-for="state in BOOLEAN_STATES" :key="state" :value="state">
      {{ BOOLEAN_LABEL[state] }}
    </option>
  </BaseSelect>

  <BaseInput
    v-else
    :id="`facet-${facet.attributeId}`"
    :model-value="scalar?.valueString ?? ''"
    :label="facet.name ?? facet.slug"
    :hint="hint"
    @update:model-value="setText"
  />
</template>
