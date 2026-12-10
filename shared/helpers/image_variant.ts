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

/** URL de la variante `name` parmi celles d'une image, ou `null` si elle manque. */
export function findVariantUrl(
  variants: ReadonlyArray<{ name: ImageVariantName; url: string }>,
  name: ImageVariantName
): string | null {
  return variants.find((variant) => variant.name === name)?.url ?? null
}

/** Variante `name` d'une image si le job l'a générée, sinon l'original. */
export function imageVariantUrl(
  image: { url: string; variants: ReadonlyArray<{ name: ImageVariantName; url: string }> },
  name: ImageVariantName
): string {
  return findVariantUrl(image.variants, name) ?? image.url
}

/**
 * Image d'une carte ou vignette produit (#334) : la variante `card` (400 px)
 * de l'image principale quand elle existe, sinon l'original. Sans image
 * principale, pas de carte : une variante orpheline n'est jamais montrée.
 */
export function productCardImageUrl(product: {
  imageUrl: string | null
  cardImageUrl: string | null
}): string | null {
  if (product.imageUrl === null) return null
  return product.cardImageUrl ?? product.imageUrl
}
