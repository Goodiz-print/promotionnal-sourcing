<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from '~/i18n'
import type { ProductImageType } from '#shared/types/product'
import { imageVariantUrl } from '#shared/helpers/image_variant'

const props = defineProps<{
  images: ProductImageType[]
  fallbackUrl: string | null
  alt: string
  // Image à afficher en grand (ex. image de la variante choisie).
  focusImageId?: number | null
}>()

const { t } = useI18n()

interface GalleryItem {
  key: string
  thumb: string
  main: string
}

// Images à afficher : la galerie si elle existe, sinon repli sur l'image
// principale dénormalisée (`products.image_url`).
const items = computed<GalleryItem[]>(() => {
  if (props.images.length > 0) {
    return props.images.map((image) => ({
      key: String(image.id),
      thumb: imageVariantUrl(image, 'card'),
      main: imageVariantUrl(image, 'detail'),
    }))
  }
  return props.fallbackUrl
    ? [{ key: props.fallbackUrl, thumb: props.fallbackUrl, main: props.fallbackUrl }]
    : []
})

const selected = ref(0)

watch(
  () => props.focusImageId,
  (imageId) => {
    const index = props.images.findIndex((image) => image.id === imageId)
    if (index >= 0) selected.value = index
  }
)
</script>

<template>
  <div v-if="items.length > 0" class="flex flex-col gap-3">
    <!-- Image prioritaire de la fiche (#334) : chargée immédiatement, jamais en différé. -->
    <img
      :src="items[selected].main"
      :alt="alt"
      width="800"
      height="800"
      loading="eager"
      fetchpriority="high"
      class="aspect-square h-auto w-full rounded-lg border border-hairline bg-sunken object-cover"
    />

    <div v-if="items.length > 1" class="grid grid-cols-4 gap-2">
      <button
        v-for="(item, index) in items"
        :key="item.key"
        type="button"
        :aria-label="t('products.show.viewImage')"
        :aria-current="index === selected"
        class="aspect-square cursor-pointer overflow-hidden rounded-md border bg-sunken transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
        :class="
          index === selected
            ? 'border-indigo-500 ring-2 ring-brand-subtle'
            : 'border-hairline hover:border-strong'
        "
        @click="selected = index"
      >
        <img
          :src="item.thumb"
          :alt="alt"
          width="400"
          height="400"
          loading="lazy"
          decoding="async"
          class="h-full w-full object-cover"
        />
      </button>
    </div>
  </div>
</template>
