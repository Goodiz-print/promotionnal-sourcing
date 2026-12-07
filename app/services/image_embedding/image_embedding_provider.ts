/**
 * Abstraction « modèle d'embeddings multimodal » (lot 3, ADR 0007) : projette une
 * image et un texte dans **le même espace**, pour comparer la photo d'un acheteur
 * aux images du catalogue et l'affiner par du texte. Jeton d'injection (les
 * interfaces n'existent pas au runtime) lié dans `providers/ai_provider.ts` :
 * `MistralImageEmbeddingProvider` quand `IMAGE_EMBEDDING_ENABLED`, sinon
 * `NullImageEmbeddingProvider`.
 *
 * Les deux méthodes lèvent `ImageEmbeddingFailedError` si aucun vecteur
 * exploitable n'est rendu.
 */
export default abstract class ImageEmbeddingProvider {
  /** Modèle appelé : enregistré avec chaque vecteur, un changement force le recalcul. */
  abstract readonly model: string

  /** Dimension des vecteurs rendus. */
  abstract readonly dimensions: number

  /** Vecteur d'une image (JPEG, PNG ou WebP). */
  abstract embedImage(image: Buffer): Promise<number[]>

  /** Vecteur d'un texte, dans l'espace des images. */
  abstract embedText(text: string): Promise<number[]>
}
