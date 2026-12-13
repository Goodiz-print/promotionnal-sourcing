/**
 * Médias des zones de marquage des flux fournisseurs (lot 4c) : calculs purs,
 * sans base ni réseau. `SupplierMarkingImageService` copie les photos,
 * `SupplierDocumentService` les gabarits.
 */
import type { MarkingPositionImage, ProductMarkingPositionInput } from '#shared/types/marking'
import type {
  NormalizedDocument,
  NormalizedMarkingPosition,
  ResolvedMarkingImages,
  SupplierMarkingMedia,
} from '#shared/types/supplier_feed'

/** Photo retenue pour une zone : celle où la zone est dessinée, sinon l'autre. */
export function markingImageUrl(position: NormalizedMarkingPosition): string | null {
  return position.imageWithAreaUrl ?? position.imageWithoutAreaUrl ?? null
}

/** Photos distinctes des zones d'une fiche. */
export function markingImageUrls(positions: NormalizedMarkingPosition[]): string[] {
  const urls = positions.map(markingImageUrl).filter((url): url is string => url !== null)
  return [...new Set(urls)]
}

/** Gabarits PDF des zones, sous forme de documents `marking_template` du flux. */
export function markingTemplateDocuments(
  positions: NormalizedMarkingPosition[]
): NormalizedDocument[] {
  return positions.flatMap(({ templateUrl }) =>
    templateUrl ? [{ url: templateUrl, type: 'marking_template' as const, name: null }] : []
  )
}

/**
 * Photo à transmettre pour une zone : rien quand les photos sont laissées telles
 * quelles (`images` à `null`) ou que la copie a échoué (la photo connue est
 * gardée), `null` quand le flux n'en annonce plus.
 */
export function markingImageInput(
  url: string | null,
  images: ResolvedMarkingImages | null
): Partial<MarkingPositionImage> {
  if (images === null) return {}
  if (url === null) return { imageStorageObjectId: null, imageSourceUrl: null }
  const id = images.byUrl.get(url)
  return id === undefined ? {} : { imageStorageObjectId: id, imageSourceUrl: url }
}

/** Gabarit et photo d'une zone importée, prêts pour `ProductMarkingService`. */
export function markingPositionMedia(
  position: NormalizedMarkingPosition,
  media: SupplierMarkingMedia
): Pick<
  ProductMarkingPositionInput,
  'templateDocumentId' | 'imageStorageObjectId' | 'imageSourceUrl'
> {
  const templateDocumentId = position.templateUrl
    ? (media.templateIds.get(position.templateUrl) ?? null)
    : null
  return { templateDocumentId, ...markingImageInput(markingImageUrl(position), media.images) }
}
