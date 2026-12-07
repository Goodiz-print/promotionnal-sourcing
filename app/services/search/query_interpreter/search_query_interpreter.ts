import type { TranslationUsage } from '#shared/types/ai'
import type { SearchInterpretationRequest } from '#shared/types/search_interpretation'

/**
 * Abstraction « modèle de langage qui interprète une requête de recherche » :
 * d'une phrase (« mug céramique moins de 2 € fabriqué en Europe ») et d'un
 * référentiel fermé, il tire un terme résiduel et des filtres. Jeton d'injection
 * (les interfaces n'existent pas au runtime) lié à son implémentation dans
 * `providers/ai_provider.ts`.
 *
 * Le driver rend la réponse **brute** du modèle (JSON parsé) : c'est
 * `sanitizeInterpretation` qui la valide contre le référentiel, quel que soit le
 * fournisseur — on ne fait jamais confiance à ce qu'un modèle renvoie.
 */
export default abstract class SearchQueryInterpreter {
  /** Modèle appelé, pour le journal des appels IA. */
  abstract readonly model: string

  /**
   * Interprète `request.query`. `usage`, si fourni, reçoit les tokens consommés.
   * Lève `SearchInterpretationFailedError` si le modèle ne rend rien d'exploitable.
   */
  abstract interpret(
    request: SearchInterpretationRequest,
    usage?: TranslationUsage
  ): Promise<unknown>
}
