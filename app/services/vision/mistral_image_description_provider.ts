import { Mistral } from '@mistralai/mistralai'
import aiConfig from '#config/ai'
import { ImageDescriptionFailedError } from '#exceptions/image_search_errors'
import ImageDescriptionProvider from '#services/vision/image_description_provider'
import {
  imageDescriptionInstructions,
  imageVocabularyMessage,
  parseImageDescription,
} from '#shared/helpers/image_search'
import { tryParseJson } from '#shared/helpers/llm'
import type { MistralChatClientLike } from '#shared/types/ai'
import type { ImageDescription, ImageDescriptionRequest } from '#shared/types/image_search'

function defaultClient(): MistralChatClientLike {
  return new Mistral({ apiKey: aiConfig.mistral.apiKey }) as unknown as MistralChatClientLike
}

/**
 * Description d'image par un modèle vision Mistral (Pixtral). La réponse est un
 * objet JSON `{ "query": "mot-clé …", "categoryId", "materialIds", "colorIds" }` :
 * quelques mots-clés produit, et les filtres choisis dans le référentiel fourni.
 */
export default class MistralImageDescriptionProvider extends ImageDescriptionProvider {
  constructor(private client: MistralChatClientLike = defaultClient()) {
    super()
  }

  async describe(request: ImageDescriptionRequest): Promise<ImageDescription> {
    const response = await this.request(request).catch((error: unknown) => {
      throw new ImageDescriptionFailedError(error instanceof Error ? error.message : 'API error')
    })

    const content = response.choices[0]?.message.content
    if (typeof content !== 'string') throw new ImageDescriptionFailedError('empty response')
    const parsed = tryParseJson(content)
    if (parsed === undefined) throw new ImageDescriptionFailedError('invalid JSON')

    const description = parseImageDescription(parsed)
    if (!description) throw new ImageDescriptionFailedError('missing query')
    return description
  }

  private request({ image, mimeType, locale, vocabulary }: ImageDescriptionRequest) {
    return this.client.chat.complete({
      model: aiConfig.vision.model,
      temperature: 0,
      maxTokens: aiConfig.vision.maxTokens,
      responseFormat: { type: 'json_object' },
      messages: [
        { role: 'system', content: imageDescriptionInstructions(locale) },
        {
          role: 'user',
          content: [
            { type: 'image_url', imageUrl: `data:${mimeType};base64,${image.toString('base64')}` },
            { type: 'text', text: imageVocabularyMessage(vocabulary) },
          ],
        },
      ],
    })
  }
}
