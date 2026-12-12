<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '~/i18n'
import BaseButton from '~/components/base/base_button.vue'
import FacetSection from '~/components/catalogue/facet_section.vue'
import ColorSwatch from '~/components/catalogue/color_swatch.vue'
import { isFacetOptionVisible } from '#shared/helpers/catalogue_filter_bar'
import type { CategoryFacetType, CategoryFacetValueType } from '#shared/types/category'

/**
 * Filtre « Couleur » : les familles en pastilles, et leurs nuances dépliées par
 * « plus de couleurs ». Familles et nuances cochées se combinent en OU (une
 * famille retient aussi les produits qui ne portent qu'une de ses nuances). Avec
 * des compteurs, une couleur sans produit est masquée, sauf si elle est cochée.
 */
const props = defineProps<{
  // Familles (N1) et nuances (N2) ; l'un ou l'autre peut manquer au référentiel.
  families?: CategoryFacetType
  shades?: CategoryFacetType
  selectedIds: number[]
  hasCounts: boolean
}>()

defineEmits<{ toggle: [valueId: number, checked: boolean] }>()

const { t } = useI18n()

function visible(values: CategoryFacetValueType[] = []): CategoryFacetValueType[] {
  return values.filter((value) =>
    isFacetOptionVisible({
      count: value.count,
      selected: props.selectedIds.includes(value.id),
      hasCounts: props.hasCounts,
    })
  )
}

const visibleFamilies = computed(() => visible(props.families?.values))
const visibleShades = computed(() => visible(props.shades?.values))

// Nuances repliées d'emblée, sauf si l'une d'elles est cochée ; ensuite le clic décide.
const toggled = ref<boolean | null>(null)
const shadesOpen = computed(
  () => toggled.value ?? visibleShades.value.some((shade) => props.selectedIds.includes(shade.id))
)

const title = computed(() => props.families?.name ?? t('products.index.color.title'))
const countOf = (value: CategoryFacetValueType) => (props.hasCounts ? value.count : null)
</script>

<template>
  <FacetSection v-if="visibleFamilies.length > 0 || visibleShades.length > 0" :title="title">
    <div class="flex flex-wrap gap-2" data-testid="color-families">
      <ColorSwatch
        v-for="value in visibleFamilies"
        :id="`attr-${value.id}`"
        :key="value.id"
        :label="value.label ?? value.value"
        :hex="value.hex"
        :count="countOf(value)"
        :checked="selectedIds.includes(value.id)"
        @toggle="(checked) => $emit('toggle', value.id, checked)"
      />
    </div>
    <template v-if="visibleShades.length > 0">
      <BaseButton
        variant="link"
        class="self-start text-body-sm"
        :aria-expanded="shadesOpen"
        @click="toggled = !shadesOpen"
      >
        {{ t(shadesOpen ? 'products.index.color.less' : 'products.index.color.more') }}
      </BaseButton>
      <div
        v-show="shadesOpen"
        class="flex flex-wrap gap-2"
        role="group"
        :aria-label="t('products.index.color.shades')"
        data-testid="color-shades"
      >
        <ColorSwatch
          v-for="value in visibleShades"
          :id="`attr-${value.id}`"
          :key="value.id"
          :label="value.label ?? value.value"
          :hex="value.hex"
          :count="countOf(value)"
          :checked="selectedIds.includes(value.id)"
          @toggle="(checked) => $emit('toggle', value.id, checked)"
        />
      </div>
    </template>
  </FacetSection>
</template>
