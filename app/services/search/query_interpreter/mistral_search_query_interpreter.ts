import { Mistral } from '@mistralai/mistralai'
import aiConfig from '#config/ai'
import { SearchInterpretationFailedError } from '#exceptions/search_errors'
import SearchQueryInterpreter from '#services/search/query_interpreter/search_query_interpreter'
import { tryParseJson } from '#shared/helpers/llm'
import {
  interpretationInstructions,
  interpretationSchema,
  interpretationUserMessage,
} from '#shared/helpers/search_interpretation'
import type { MistralChatClientLike, TranslationUsage } from '#shared/types/ai'
import type { SearchInterpretationRequest } from '#shared/types/search_interpretation'

type MistralChatResponse = Awaited<ReturnType<MistralChatClientLike['chat']['complete']>>

/** Tokens consommés, tels que l'API les rend (zéro quand elle ne les donne pas). */
function tokensOf(response: MistralChatResponse): TranslationUsage {
  return {
    promptTokens: response.usage?.promptTokens ?? 0,
    completionTokens: response.usage?.completionTokens ?? 0,
  }
}

function defaultClient(): MistralChatClientLike {
  return new Mistral({ apiKey: aiConfig.mistral.apiKey }) as unknown as MistralChatClientLike
}

/**
 * Interprétation d'une requête par Mistral, en **sortie structurée** (`json_schema`
 * strict) : même schéma et même consigne que le driver Claude.
 */
export default class MistralSearchQueryInterpreter extends SearchQueryInterpreter {
  readonly model = aiConfig.search.model

  constructor(private client: MistralChatClientLike = defaultClient()) {
    super()
  }

  async interpret(
    request: SearchInterpretationRequest,
    usage?: TranslationUsage
  ): Promise<unknown> {
    const response = await this.request(request).catch((error: unknown) => {
      throw new SearchInterpretationFailedError(
        error instanceof Error ? error.message : 'API error'
      )
    })
    if (usage) Object.assign(usage, tokensOf(response))

    const parsed = tryParseJson(this.content(response))
    if (parsed === undefined) throw new SearchInterpretationFailedError('invalid JSON')
    return parsed
  }

  /** Texte de la réponse ; lève si elle est tronquée ou vide. */
  private content(response: MistralChatResponse): string {
    const choice = response.choices[0]
    if (choice?.finishReason === 'length') {
      throw new SearchInterpretationFailedError('response truncated (max_tokens)')
    }
    const content = choice?.message.content
    if (typeof content !== 'string') throw new SearchInterpretationFailedError('empty response')
    return content
  }

  private request(request: SearchInterpretationRequest) {
    return this.client.chat.complete(
      {
        model: this.model,
        temperature: 0,
        maxTokens: aiConfig.search.maxTokens,
        responseFormat: {
          type: 'json_schema',
          jsonSchema: {
            name: 'search_interpretation',
            schemaDefinition: interpretationSchema(),
            strict: true,
          },
        },
        messages: [
          { role: 'system', content: interpretationInstructions(request.locale) },
          { role: 'user', content: interpretationUserMessage(request) },
        ],
      },
      // Appel fait pendant la requête HTTP de l'acheteur : délai court.
      { timeoutMs: aiConfig.search.timeoutMs, signal: request.signal }
    )
  }
}
