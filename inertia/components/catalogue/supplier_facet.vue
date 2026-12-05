<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/i18n'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import FacetSection from '~/components/catalogue/facet_section.vue'
import FacetOption from '~/components/catalogue/facet_option.vue'
import type { SupplierFacetBarType } from '#shared/types/supplier'

/**
 * Facette « Fournisseur » du catalogue, transverse aux catégories : les
 * fournisseurs qui ont le plus de produits pour les filtres en cours. Avec des
 * compteurs, ceux sans produit sont masqués, sauf s'ils sont cochés (pour
 * pouvoir les décocher).
 */
const props = defineProps<{
  facet: SupplierFacetBarType
  selectedIds: number[]
}>()

defineEmits<{ toggle: [supplierId: number, checked: boolean] }>()

const { t } = useI18n()

const visible = computed(() =>
  props.facet.suppliers.filter(
    (supplier) =>
      supplier.count === null || supplier.count > 0 || props.selectedIds.includes(supplier.id)
  )
)
</script>

<template>
  <FacetSection
    v-if="visible.length > 0"
    :title="t('products.index.supplier.title')"
    :default-open="selectedIds.length > 0"
  >
    <BaseCheckbox
      v-for="supplier in visible"
      :id="`supplier-${supplier.id}`"
      :key="supplier.id"
      :model-value="selectedIds.includes(supplier.id)"
      @update:model-value="(checked) => $emit('toggle', supplier.id, checked)"
    >
      <FacetOption :label="supplier.name" :count="supplier.count" />
    </BaseCheckbox>
  </FacetSection>
</template>
