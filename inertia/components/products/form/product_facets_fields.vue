<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/i18n'
import ProductFacetField from '~/components/products/form/product_facet_field.vue'
import type { CategoryAttributeType } from '#shared/types/category'

/**
 * Caractéristiques de la catégorie choisie : d'abord les filtres de recherche,
 * puis les champs de fiche. Vide tant qu'aucune catégorie n'est choisie.
 */
const props = defineProps<{ facets: CategoryAttributeType[]; categorySelected: boolean }>()

const { t } = useI18n()

const filterFacets = computed(() => props.facets.filter((facet) => facet.isFilter))
const sheetFacets = computed(() => props.facets.filter((facet) => !facet.isFilter))
</script>

<template>
  <div class="flex flex-col gap-6">
    <p v-if="!categorySelected" class="text-body-sm text-text-secondary">
      {{ t('products.manage.facetPickCategory') }}
    </p>
    <p v-else-if="facets.length === 0" class="text-body-sm text-text-secondary">
      {{ t('products.manage.noFacets') }}
    </p>
    <template v-else>
      <section v-if="filterFacets.length > 0" class="flex flex-col gap-4">
        <p class="text-body-sm font-semibold text-text-primary">
          {{ t('products.manage.facetFilters') }}
        </p>
        <ProductFacetField v-for="facet in filterFacets" :key="facet.attributeId" :facet="facet" />
      </section>
      <section v-if="sheetFacets.length > 0" class="flex flex-col gap-4">
        <p class="text-body-sm font-semibold text-text-primary">
          {{ t('products.manage.facetSheet') }}
        </p>
        <ProductFacetField v-for="facet in sheetFacets" :key="facet.attributeId" :facet="facet" />
      </section>
    </template>
  </div>
</template>
