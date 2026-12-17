<script setup lang="ts">
import { Head } from '@inertiajs/vue3'
import { useI18n } from '~/i18n'
import { urlFor } from '~/client'
import BasePageHeader from '~/components/base/base_page_header.vue'
import ProductForm from '~/components/products/form/product_form.vue'
import ProductQualityBanner from '~/components/products/product_quality_banner.vue'
import DocumentManager from '~/components/documents/document_manager.vue'
import type { CategoryAttributeType, CategoryType } from '#shared/types/category'
import type { AttributeWithValuesType } from '#shared/types/attribute'
import type { CertificationType } from '#shared/types/certification'
import type { MarkingTechniqueType } from '#shared/types/marking'
import type { ProductEditType } from '#shared/types/product'
import { PRODUCT_DOCUMENT_TYPES } from '#shared/types/document'

const props = defineProps<{
  product: ProductEditType
  categories: CategoryType[]
  facets: CategoryAttributeType[]
  variantAxes: AttributeWithValuesType[]
  certifications: CertificationType[]
  markingTechniques: MarkingTechniqueType[]
}>()

const { t, locale } = useI18n()
</script>

<template>
  <Head :title="t('products.manage.editTitle')" />

  <div class="flex w-full flex-col gap-8">
    <BasePageHeader
      :title="t('products.manage.editTitle')"
      :back-href="urlFor('supplier.products.index', { locale })"
      :back-label="t('products.manage.backToList')"
    />
    <ProductQualityBanner :quality="product.quality" />
    <ProductForm
      mode="edit"
      :product="product"
      :categories="categories"
      :facets="facets"
      :variant-axes="variantAxes"
      :certifications="certifications"
      :marking-techniques="markingTechniques"
    />

    <DocumentManager
      class="mt-4"
      :documents="product.documents"
      :store-url="urlFor('supplier.products.documents.store', { locale, id: props.product.id })"
      :destroy-url="
        (document) =>
          urlFor('supplier.products.documents.destroy', {
            locale,
            id: props.product.id,
            documentId: document.id,
          })
      "
      :kinds="PRODUCT_DOCUMENT_TYPES"
      field="type"
      option-label-key="documents.types"
      field-label-key="documents.fields.type"
      :label-for="(document) => t(`documents.types.${document.type}`)"
      :title="t('documents.datasheet.title')"
      :empty-label="t('documents.datasheet.empty')"
    />
  </div>
</template>
