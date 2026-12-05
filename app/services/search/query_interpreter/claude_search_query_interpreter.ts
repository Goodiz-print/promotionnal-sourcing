import { inject } from '@adonisjs/core'
import Anthropic from '@anthropic-ai/sdk'
import aiConfig from '#config/ai'
import { SearchInterpretationFailedError } from '#exceptions/search_errors'
import SearchQueryInterpreter from '#services/search/query_interpreter/search_query_interpreter'
import { claudeText, tryParseJson } from '#shared/helpers/llm'
import {
  interpretationInstructions,
  interpretationSchema,
  interpretationUserMessage,
} from '#shared/helpers/search_interpretation'
import type { TranslationUsage } from '#shared/types/ai'
import type { SearchInterpretationRequest } from '#shared/types/search_interpretation'

/**
 * Interprétation d'une requête par Claude (API Anthropic, sortie structurée) :
 * la réponse est contrainte par `interpretationSchema`. Appel fait pendant la
 * requête HTTP de l'acheteur : délai court, aucun réessai du SDK.
 */
@inject()
export default class ClaudeSearchQueryInterpreter extends SearchQueryInterpreter {
  readonly model = aiConfig.search.model

  constructor(private client: Anthropic) {
    super()
  }

  async interpret(
    request: SearchInterpretationRequest,
    usage?: TranslationUsage
  ): Promise<unknown> {
    const message = await this.request(request).catch((error: unknown) => {
      throw new SearchInterpretationFailedError(
        error instanceof Error ? error.message : 'API error'
      )
    })
    if (usage) {
      usage.promptTokens = message.usage.input_tokens
      usage.completionTokens = message.usage.output_tokens
    }
    if (message.stop_reason === 'refusal') throw new SearchInterpretationFailedError('refusal')
    // Plafond de sortie atteint (réflexion comprise) : le dire, plutôt que « invalid JSON ».
    if (message.stop_reason === 'max_tokens') {
      throw new SearchInterpretationFailedError('response truncated (max_tokens)')
    }

    const parsed = tryParseJson(claudeText(message.content))
    if (parsed === undefined) throw new SearchInterpretationFailedError('invalid JSON')
    return parsed
  }

  private request(request: SearchInterpretationRequest) {
    return this.client.messages.create(
      {
        model: this.model,
        max_tokens: aiConfig.search.maxTokens,
        // Extraction simple : effort bas (peu de réflexion, réponse rapide).
        output_config: {
          effort: 'low',
          format: { type: 'json_schema', schema: interpretationSchema() },
        },
        system: interpretationInstructions(request.locale),
        messages: [{ role: 'user', content: interpretationUserMessage(request) }],
      },
      { timeout: aiConfig.search.timeoutMs, maxRetries: 0, signal: request.signal }
    )
  }
}
