import { IMAGE_VARIANTS } from '#shared/types/image_variant'
import type { ImageVariantName } from '#shared/types/image_variant'

/**
 * Images (copiées dans le stockage) dont au moins une variante manque : leur
 * génération est à planifier. Une image sans objet stocké est ignorée (rien à
 * redimensionner).
 */
export function imageIdsMissingVariants(
  images: Array<{ id: number; storageObjectId: number | null }>,
  variants: Array<{ productImageId: number; name: ImageVariantName }>
): number[] {
  const done = Map.groupBy(variants, (variant) => variant.productImageId)
  const isComplete = (imageId: number) => {
    const names = new Set((done.get(imageId) ?? []).map((variant) => variant.name))
    return IMAGE_VARIANTS.every((variant) => names.has(variant.name))
  }
  return images
    .filter((image) => image.storageObjectId !== null && !isComplete(image.id))
    .map((image) => image.id)
}
