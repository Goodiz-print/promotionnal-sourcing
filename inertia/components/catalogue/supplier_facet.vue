<script setup lang="ts">
import { computed, ref } from 'vue'
import { Search } from 'lucide-vue-next'
import { useI18n } from '~/i18n'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import BaseInput from '~/components/base/base_input.vue'
import FacetSection from '~/components/catalogue/facet_section.vue'
import FacetOption from '~/components/catalogue/facet_option.vue'
import { visibleSupplierFacets } from '#shared/helpers/supplier_facet'
import { SUPPLIER_FACET_VISIBLE } from '#shared/types/search'
import type { SupplierFacetBarType } from '#shared/types/supplier'

/**
 * Facette « Fournisseur » du catalogue, transverse aux catégories : les
 * fournisseurs qui ont le plus de produits pour les filtres en cours. Les
 * premiers sont affichés d'emblée ; quand la liste est plus longue, un champ de
 * recherche trouve les autres par leur nom.
 */
const props = defineProps<{
  facet: SupplierFacetBarType
  selectedIds: number[]
}>()

defineEmits<{ toggle: [supplierId: number, checked: boolean] }>()

const { t } = useI18n()

const query = ref('')

const view = computed(() =>
  visibleSupplierFacets(props.facet.suppliers, {
    selectedIds: props.selectedIds,
    query: query.value,
    limit: SUPPLIER_FACET_VISIBLE,
  })
)
</script>

<template>
  <FacetSection
    v-if="view.suppliers.length > 0 || view.searchable"
    :title="t('products.index.supplier.title')"
    :default-open="selectedIds.length > 0"
  >
    <BaseInput
      v-if="view.searchable"
      id="supplier-facet-search"
      v-model="query"
      type="search"
      :label="t('products.index.supplier.search')"
      autocomplete="off"
    >
      <template #prefix><Search class="size-4" aria-hidden="true" /></template>
    </BaseInput>
    <BaseCheckbox
      v-for="supplier in view.suppliers"
      :id="`supplier-${supplier.id}`"
      :key="supplier.id"
      :model-value="selectedIds.includes(supplier.id)"
      @update:model-value="(checked) => $emit('toggle', supplier.id, checked)"
    >
      <FacetOption :label="supplier.name" :count="supplier.count" />
    </BaseCheckbox>
    <p
      v-if="view.suppliers.length === 0"
      class="text-body-sm text-text-muted"
      data-testid="supplier-facet-empty"
    >
      {{ t('products.index.supplier.empty') }}
    </p>
  </FacetSection>
</template>
