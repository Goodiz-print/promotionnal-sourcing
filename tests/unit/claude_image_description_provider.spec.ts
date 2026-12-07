import { test } from '@japa/runner'
import aiConfig from '#config/ai'
import { ImageDescriptionFailedError } from '#exceptions/image_search_errors'
import ClaudeImageDescriptionProvider from '#services/vision/claude_image_description_provider'
import { imageDescriptionSchema } from '#shared/helpers/image_search'
import { fakeClaudeClient, type FakeClaudeReply } from '#tests/utils/fake_claude_client'

const IMAGE = Buffer.from('fake-jpeg')
const VOCABULARY = {
  categories: [{ id: 3, label: 'Gourdes' }],
  materials: [{ id: 7, label: 'Inox' }],
  colors: [{ id: 9, label: 'Bleu' }],
}
const REQUEST = { image: IMAGE, mimeType: 'image/jpeg', locale: 'fr', vocabulary: VOCABULARY }

const describeWith = (reply: FakeClaudeReply | Error, mimeType = 'image/jpeg') =>
  new ClaudeImageDescriptionProvider(fakeClaudeClient(reply).client).describe({
    ...REQUEST,
    mimeType,
  })

test.group('ClaudeImageDescriptionProvider', () => {
  test('envoie l’image en base64 et rend la requête du modèle', async ({ assert }) => {
    const { client, requests, requestOptions } = fakeClaudeClient({
      text: JSON.stringify({ query: 'gourde inox isotherme' }),
      leadingBlocks: [{ type: 'thinking' }],
    })

    const result = await new ClaudeImageDescriptionProvider(client).describe(REQUEST)

    assert.deepEqual(result, {
      query: 'gourde inox isotherme',
      categoryId: undefined,
      materialIds: undefined,
      colorIds: undefined,
    })
    const [request] = requests
    assert.equal(request.model, aiConfig.vision.model)
    assert.equal(request.max_tokens, aiConfig.vision.maxTokens)
    assert.include(request.system as string, 'code "fr"')
    assert.deepEqual(request.messages, [
      {
        role: 'user',
        content: [
          {
            type: 'image',
            source: { type: 'base64', media_type: 'image/jpeg', data: IMAGE.toString('base64') },
          },
          // Référentiel fermé dans lequel le modèle choisit ses filtres.
          { type: 'text', text: JSON.stringify({ vocabulary: VOCABULARY }) },
        ],
      },
    ])
    assert.deepEqual(request.output_config, {
      effort: 'low',
      format: { type: 'json_schema', schema: imageDescriptionSchema() },
    })
    // Requête HTTP de l'acheteur en attente : délai court, aucun réessai du SDK.
    assert.deepEqual(requestOptions, [{ timeout: aiConfig.vision.timeoutMs, maxRetries: 0 }])
    assert.isAtMost(aiConfig.vision.timeoutMs, 30_000)
  })

  test('une réponse coupée par le plafond de sortie est dite tronquée', async ({ assert }) => {
    await assert.rejects(
      () => describeWith({ text: '{"que', stopReason: 'max_tokens' }),
      /response truncated/
    )
    await assert.rejects(() => describeWith({ stopReason: 'max_tokens' }), /response truncated/)
  })

  test('une réponse qui n’est pas du JSON est rejetée', async ({ assert }) => {
    await assert.rejects(() => describeWith({ text: 'une gourde' }), /invalid JSON/)
  })

  test('une requête absente ou vide est rejetée', async ({ assert }) => {
    await assert.rejects(() => describeWith({ text: '{}' }), /missing query/)
    await assert.rejects(() => describeWith({ text: '{"query":"  "}' }), /missing query/)
    await assert.rejects(() => describeWith({ text: 'null' }), /missing query/)
    await assert.rejects(() => describeWith({}), /empty response/)
  })

  test('un refus du modèle est un échec de description', async ({ assert }) => {
    await assert.rejects(() => describeWith({ stopReason: 'refusal' }), ImageDescriptionFailedError)
  })

  test('un format d’image non accepté est rejeté sans appeler l’API', async ({ assert }) => {
    const { client, requests } = fakeClaudeClient({ text: '{"query":"x"}' })
    await assert.rejects(
      () =>
        new ClaudeImageDescriptionProvider(client).describe({ ...REQUEST, mimeType: 'image/tiff' }),
      /unsupported image type "image\/tiff"/
    )
    assert.lengthOf(requests, 0)
  })

  test('une erreur de l’API est rapportée comme un échec de description', async ({ assert }) => {
    const attempt = () => describeWith(new Error('503 Service Unavailable'))
    await assert.rejects(attempt, ImageDescriptionFailedError)
    await assert.rejects(attempt, /503 Service/)
  })
})
