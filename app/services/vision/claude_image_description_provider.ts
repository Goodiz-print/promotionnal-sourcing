import { inject } from '@adonisjs/core'
import Anthropic from '@anthropic-ai/sdk'
import aiConfig from '#config/ai'
import { ImageDescriptionFailedError } from '#exceptions/image_search_errors'
import ImageDescriptionProvider from '#services/vision/image_description_provider'
import {
  imageDescriptionInstructions,
  imageDescriptionSchema,
  imageVocabularyMessage,
  parseImageDescription,
} from '#shared/helpers/image_search'
import { claudeImageMediaType, claudeText, tryParseJson } from '#shared/helpers/llm'
import type { ClaudeImageMediaType } from '#shared/types/ai'
import type { ImageDescription, ImageDescriptionRequest } from '#shared/types/image_search'

/**
 * Description d'image par Claude (API Anthropic, sortie structurée). Même contrat
 * que le driver Mistral : mots-clés produit et filtres choisis dans le référentiel
 * fourni (catégorie, matière, couleur), validés ensuite par l'appelant.
 */
@inject()
export default class ClaudeImageDescriptionProvider extends ImageDescriptionProvider {
  constructor(private client: Anthropic) {
    super()
  }

  async describe(request: ImageDescriptionRequest): Promise<ImageDescription> {
    const mediaType = claudeImageMediaType(request.mimeType)
    if (!mediaType) {
      throw new ImageDescriptionFailedError(`unsupported image type "${request.mimeType}"`)
    }

    const message = await this.request(request, mediaType).catch((error: unknown) => {
      throw new ImageDescriptionFailedError(error instanceof Error ? error.message : 'API error')
    })
    if (message.stop_reason === 'refusal') throw new ImageDescriptionFailedError('refusal')
    // Plafond de sortie atteint (réflexion comprise) : le dire, plutôt que « invalid JSON ».
    if (message.stop_reason === 'max_tokens') {
      throw new ImageDescriptionFailedError('response truncated (max_tokens)')
    }
    return this.parse(claudeText(message.content))
  }

  private parse(text: string): ImageDescription {
    if (!text) throw new ImageDescriptionFailedError('empty response')
    const parsed = tryParseJson(text)
    if (parsed === undefined) throw new ImageDescriptionFailedError('invalid JSON')

    const description = parseImageDescription(parsed)
    if (!description) throw new ImageDescriptionFailedError('missing query')
    return description
  }

  private request(request: ImageDescriptionRequest, mediaType: ClaudeImageMediaType) {
    return this.client.messages.create(
      {
        model: aiConfig.vision.model,
        max_tokens: aiConfig.vision.maxTokens,
        output_config: {
          effort: 'low',
          format: { type: 'json_schema', schema: imageDescriptionSchema() },
        },
        system: imageDescriptionInstructions(request.locale),
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: mediaType,
                  data: request.image.toString('base64'),
                },
              },
              { type: 'text', text: imageVocabularyMessage(request.vocabulary) },
            ],
          },
        ],
      },
      // Requête HTTP en cours côté acheteur : délai court, pas de réessai du SDK.
      { timeout: aiConfig.vision.timeoutMs, maxRetries: 0 }
    )
  }
}
