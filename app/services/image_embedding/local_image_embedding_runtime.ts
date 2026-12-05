/**
 * Abstraction « modèle image + texte exécuté dans le processus » : rend les
 * vecteurs **bruts** d'une image et d'un texte dans le même espace. Jeton
 * d'injection lié dans `providers/ai_provider.ts` à
 * `SiglipImageEmbeddingRuntime` ; les tests lui substituent un faux, pour ne
 * jamais charger le modèle (plusieurs centaines de Mo).
 *
 * `LocalImageEmbeddingProvider` normalise et vérifie ce qu'il rend.
 */
export default abstract class LocalImageEmbeddingRuntime {
  /** Vecteur brut d'une image (JPEG, PNG ou WebP). */
  abstract embedImage(image: Buffer): Promise<number[]>

  /** Vecteur brut d'un texte déjà préparé pour le modèle. */
  abstract embedText(text: string): Promise<number[]>
}
