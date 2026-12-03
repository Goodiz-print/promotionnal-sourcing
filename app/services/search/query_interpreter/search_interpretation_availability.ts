import aiConfig from '#config/ai'
import { llmApiKey } from '#shared/helpers/llm'

/**
 * L'interprétation des requêtes est-elle utilisable ? Fonction activée
 * (`AI_SEARCH_INTERPRETATION_ENABLED`) et clé d'un fournisseur (Claude ou Mistral)
 * présente. Lue à chaque appel : la barre de recherche (prop partagée) s'en sert
 * sans dépendre du service ni du client IA.
 */
export function isSearchInterpretationAvailable(): boolean {
  return aiConfig.search.enabled && Boolean(llmApiKey(aiConfig))
}
