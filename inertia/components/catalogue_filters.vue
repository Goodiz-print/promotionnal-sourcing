<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '~/i18n'
import BaseSelect from '~/components/base/base_select.vue'
import BaseCheckbox from '~/components/base/base_checkbox.vue'
import BaseButton from '~/components/base/base_button.vue'
import FacetSection from '~/components/catalogue/facet_section.vue'
import FacetGroup from '~/components/catalogue/facet_group.vue'
import CertificationFacet from '~/components/catalogue/certification_facet.vue'
import SupplierFacet from '~/components/catalogue/supplier_facet.vue'
import NumericFacetGroup from '~/components/catalogue/numeric_facet_group.vue'
import EnumFacetGroup from '~/components/catalogue/enum_facet_group.vue'
import { CATALOGUE_FLAGS, useCatalogueFilters } from '~/composables/use_catalogue_filters'
import { moqThresholdOptions } from '#shared/helpers/catalogue_filters'
import type { CategoryType, CategoryFacetBarType } from '#shared/types/category'
import type { CertificationFacetBarType } from '#shared/types/certification'
import type { SupplierFacetBarType } from '#shared/types/supplier'
import {
  ORIGIN_ZONES,
  type OriginZone,
  type CatalogueNumericFacetsType,
  type CatalogueEnumFacetsType,
  type ProductDirectoryFilters,
} from '#shared/types/product'

const props = defineProps<{
  filters: ProductDirectoryFilters
  categories: CategoryType[]
  facetBar: CategoryFacetBarType
  certificationFacet: CertificationFacetBarType
  // Fournisseurs les plus fournis ; absente = facette non affichée.
  supplierFacet?: SupplierFacetBarType
  numericFacets: CatalogueNumericFacetsType
  // Compteurs provenance / stock ; absents = toutes les options affichées.
  enumFacets?: CatalogueEnumFacetsType
}>()

const emit = defineEmits<{
  apply: [filters: ProductDirectoryFilters]
}>()

const { t } = useI18n()

const originLabel = (zone: OriginZone) => t(`products.index.origin.${zone}`)

// Seuils de quantité minimum proposés, plus le plafond en place s'il vient
// d'ailleurs (requête interprétée, lien) : il doit rester visible et retirable.
const moqOptions = computed(() =>
  moqThresholdOptions(
    props.numericFacets.moq.thresholds.map((threshold) => threshold.value),
    props.filters.moqMax
  )
)

// Copie locale des filtres pilotée par le composable : la barre remonte l'état
// complet au parent via `apply`, et se resynchronise avec les filtres du serveur.
const {
  state,
  hasActiveFilters,
  onCategory,
  setFlag,
  toggleOriginZone,
  toggleValue,
  toggleCertification,
  toggleSupplier,
  toggleBucket,
  setMoqMax,
  toggleAttributeRange,
  reset,
} = useCatalogueFilters(
  () => props.filters,
  (filters) => emit('apply', filters)
)
</script>

<template>
  <div class="flex flex-col gap-5">
    <div class="flex items-center justify-between gap-3">
      <h2 class="text-eyebrow text-text-muted">{{ t('products.index.filtersTitle') }}</h2>
      <BaseButton v-if="hasActiveFilters" variant="link" class="text-body-sm" @click="reset">
        {{ t('products.index.reset') }}
      </BaseButton>
    </div>

    <BaseSelect
      id="category"
      :model-value="state.categoryId === null ? '' : String(state.categoryId)"
      :label="t('products.index.category')"
      @update:model-value="onCategory"
    >
      <option value="">{{ t('products.index.allCategories') }}</option>
      <option v-for="category in categories" :key="category.id" :value="String(category.id)">
        {{ category.name ?? category.slug }}
      </option>
    </BaseSelect>

    <!-- Interrupteurs booléens transverses (nouveautés, éco). -->
    <FacetSection :title="t('products.index.quickFilters')">
      <BaseCheckbox
        v-for="flag in CATALOGUE_FLAGS"
        :id="flag"
        :key="flag"
        :model-value="state[flag]"
        :label="t(`products.index.${flag}`)"
        @update:model-value="(checked: boolean) => setFlag(flag, checked)"
      />
    </FacetSection>

    <!-- Provenance (écart 9) et stock (plan L98) : facettes d'énumération transverses. -->
    <EnumFacetGroup
      :title="t('products.index.origin.title')"
      :options="ORIGIN_ZONES"
      :selected="state.originZones"
      :counts="enumFacets?.origin"
      :label-for="originLabel"
      id-prefix="origin"
      @toggle="toggleOriginZone"
    />
    <!-- Facette Stock désactivée pour le moment (backend et composable conservés pour la réactiver). -->

    <!-- Prix : tranches, toujours affichées. Quantité minimum : un seuil « ≤ N ». -->
    <NumericFacetGroup
      :title="t('products.index.price.title')"
      id-prefix="price"
      :facet="numericFacets.price"
      :selected-indices="state.priceBuckets"
      :suffix="t('products.index.price.currency')"
      @toggle="toggleBucket"
    />
    <BaseSelect
      id="moq-max"
      :model-value="state.moqMax === null ? '' : String(state.moqMax)"
      :label="t('products.index.moq.title')"
      @update:model-value="(value: string | null) => setMoqMax(value ? Number(value) : null)"
    >
      <option value="">{{ t('products.index.moq.any') }}</option>
      <option v-for="threshold in moqOptions" :key="threshold" :value="String(threshold)">
        {{ t('products.index.moq.atMost', { max: threshold }) }}
      </option>
    </BaseSelect>

    <!-- Labels de conformité (écart 4, ÉTAPE 6) : facette transverse aux
         catégories, donc toujours affichée (indépendante de la sélection). -->
    <CertificationFacet
      :facet="certificationFacet"
      :selected-ids="state.certificationIds"
      @toggle="toggleCertification"
    />

    <SupplierFacet
      v-if="supplierFacet"
      :facet="supplierFacet"
      :selected-ids="state.supplierIds"
      @toggle="toggleSupplier"
    />

    <p
      v-if="state.categoryId === null"
      class="border-t border-hairline pt-5 text-body-sm text-text-muted"
    >
      {{ t('products.index.selectCategoryForFilters') }}
    </p>

    <FacetGroup
      v-for="attribute in facetBar.attributes"
      :key="attribute.attributeId"
      :attribute="attribute"
      :selected-ids="state.attributeValueIds"
      :selected-ranges="state.attributeRanges"
      :has-counts="facetBar.hasCounts"
      @toggle="toggleValue"
      @toggle-range="toggleAttributeRange"
    />
  </div>
</template>
