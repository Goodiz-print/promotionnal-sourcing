import type { ImageDescription, ImageDescriptionRequest } from '#shared/types/image_search'

/**
 * Abstraction « modèle vision » : décrit une image en mots-clés de recherche et
 * choisit, dans un référentiel fermé, la catégorie, la matière et la couleur du
 * produit. Jeton d'injection (les interfaces n'existent pas au runtime) lié à
 * son implémentation dans `providers/ai_provider.ts`.
 *
 * Le driver rend la réponse **brute** du modèle : seuls les mots-clés sont
 * garantis non vides, les identifiants sont validés par l'appelant
 * (`sanitizeImageDescription`). Lève `ImageDescriptionFailedError` sinon.
 */
export default abstract class ImageDescriptionProvider {
  /** Décrit `request.image` (JPEG/PNG/WebP) dans la langue `request.locale`. */
  abstract describe(request: ImageDescriptionRequest): Promise<ImageDescription>
}
