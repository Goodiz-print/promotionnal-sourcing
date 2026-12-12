<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/i18n'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import FacetSection from '~/components/catalogue/facet_section.vue'
import FacetOption from '~/components/catalogue/facet_option.vue'
import RangeInputs from '~/components/catalogue/range_inputs.vue'
import { useRangeLabel } from '~/composables/use_range_label'
import {
  attributeBounds,
  facetControl,
  isFacetOptionVisible,
} from '#shared/helpers/catalogue_filter_bar'
import type { NumericBounds } from '#shared/types/catalogue_filters'
import type { CategoryFacetType, CategoryFacetValueType } from '#shared/types/category'
import type { AttributeRangeSelectionType } from '#shared/types/product'

/**
 * Filtre d'un attribut du référentiel, un contrôle par type : des cases pour
 * une liste (valeurs) ou un nombre à tranches, une case « Oui » pour un oui /
 * non, deux champs min et max pour un nombre sans tranches.
 */
const props = withDefaults(
  defineProps<{
    attribute: CategoryFacetType
    selectedIds: number[]
    // Tranches d'attributs EAV cochées (tous attributs confondus) — filtrées par slug.
    selectedRanges: AttributeRangeSelectionType[]
    // Attributs oui / non cochés (tous attributs confondus).
    selectedFlagIds?: number[]
    hasCounts: boolean
  }>(),
  { selectedFlagIds: () => [] }
)

const emit = defineEmits<{
  toggle: [valueId: number, checked: boolean]
  toggleRange: [slug: string, minValue: number | null, maxValue: number | null, checked: boolean]
  toggleFlag: [attributeId: number, checked: boolean]
  bounds: [slug: string, bounds: NumericBounds]
}>()

const { t } = useI18n()
const rangeLabel = useRangeLabel()

const control = computed(() => facetControl(props.attribute))
const flagChecked = computed(() => props.selectedFlagIds.includes(props.attribute.attributeId))
const bounds = computed(() => attributeBounds(props.selectedRanges, props.attribute.slug))

// Avec des compteurs, on masque les valeurs à 0 (indisponibles dans la
// catégorie) — sauf celles déjà cochées, pour pouvoir les décocher. Sans
// compteur (moteur inerte), on affiche tout.
const visibleValues = computed<CategoryFacetValueType[]>(() =>
  props.attribute.values.filter((value) =>
    isFacetOptionVisible({
      count: value.count,
      selected: props.selectedIds.includes(value.id),
      hasCounts: props.hasCounts,
    })
  )
)

// Un oui / non sans aucun produit « oui » est masqué, sauf s'il est coché ; un
// intervalle libre est toujours proposé.
const isShown = computed(() => {
  if (control.value === 'bounds') return true
  if (control.value === 'options') {
    return visibleValues.value.length > 0 || props.attribute.ranges.length > 0
  }
  return isFacetOptionVisible({
    count: props.attribute.flagCount,
    selected: flagChecked.value,
    hasCounts: props.hasCounts,
  })
})

// Liste en ET : le produit doit porter toutes les valeurs cochées, on le dit.
const hint = computed(() =>
  control.value === 'options' && props.attribute.filterMode === 'all'
    ? t('products.index.allCriteria')
    : ''
)

const unitSuffix = computed(() => props.attribute.unit ?? '')

// Une tranche est cochée quand le slug de l'attribut + ses bornes figurent dans la
// sélection courante (`[min, max[` identifié par slug + bornes).
function isRangeSelected(minValue: number | null, maxValue: number | null): boolean {
  return props.selectedRanges.some(
    (range) =>
      range.slug === props.attribute.slug &&
      range.minValue === minValue &&
      range.maxValue === maxValue
  )
}
</script>

<template>
  <FacetSection v-if="isShown" :title="attribute.name ?? attribute.slug" :hint="hint">
    <!-- Oui / non : une seule case « Oui » (décochée = pas de filtre). -->
    <BaseCheckbox
      v-if="control === 'flag'"
      :id="`attr-flag-${attribute.attributeId}`"
      :model-value="flagChecked"
      @update:model-value="(checked) => emit('toggleFlag', attribute.attributeId, checked)"
    >
      <FacetOption
        :label="t('products.index.yes')"
        :count="hasCounts ? attribute.flagCount : null"
      />
    </BaseCheckbox>

    <!-- Nombre sans tranches : intervalle libre. -->
    <RangeInputs
      v-else-if="control === 'bounds'"
      :id-prefix="`attr-bounds-${attribute.slug}`"
      :min="bounds.min"
      :max="bounds.max"
      :unit="unitSuffix"
      @apply="(value) => emit('bounds', attribute.slug, value)"
    />

    <template v-else>
      <!-- Valeurs énumérées (matière, propres à la catégorie). -->
      <BaseCheckbox
        v-for="value in visibleValues"
        :id="`attr-${value.id}`"
        :key="value.id"
        :model-value="selectedIds.includes(value.id)"
        @update:model-value="(checked) => emit('toggle', value.id, checked)"
      >
        <FacetOption
          :label="value.label ?? value.value"
          :hex="value.hex"
          :count="hasCounts ? value.count : null"
        />
      </BaseCheckbox>

      <!-- Tranches numériques (plan L125) : cliquables, mêmes OU/compteurs que les valeurs. -->
      <BaseCheckbox
        v-for="(range, index) in attribute.ranges"
        :id="`attr-range-${attribute.slug}-${index}`"
        :key="`range-${index}`"
        :model-value="isRangeSelected(range.minValue, range.maxValue)"
        @update:model-value="
          (checked) => emit('toggleRange', attribute.slug, range.minValue, range.maxValue, checked)
        "
      >
        <FacetOption
          :label="rangeLabel(range.minValue, range.maxValue, unitSuffix)"
          :count="hasCounts ? range.count : null"
        />
      </BaseCheckbox>
    </template>
  </FacetSection>
</template>
