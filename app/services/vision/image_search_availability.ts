import aiConfig from '#config/ai'
import searchConfig from '#config/search'
import { llmApiKey } from '#shared/helpers/llm'

/**
 * La description d'image est-elle utilisable ? Fonction activée
 * (`AI_VISION_ENABLED`) et clé d'un fournisseur (Claude ou Mistral) présente.
 */
export function isImageDescriptionAvailable(): boolean {
  return aiConfig.vision.enabled && Boolean(llmApiKey(aiConfig))
}

/** La similarité visuelle est-elle active (`IMAGE_EMBEDDING_ENABLED`) ? */
export function isImageSimilarityAvailable(): boolean {
  return searchConfig.imageEmbedder.enabled
}

/**
 * La recherche par image est-elle utilisable ? Il suffit de l'un des deux :
 * la similarité visuelle, ou la description (repli par mots-clés). Lue à chaque
 * appel : les pages publiques s'en servent sans dépendre des services IA.
 */
export function isImageSearchAvailable(): boolean {
  return isImageDescriptionAvailable() || isImageSimilarityAvailable()
}
