import { test } from '@japa/runner'
import MistralImageDescriptionProvider from '#services/vision/mistral_image_description_provider'
import type { MistralChatClientLike } from '#shared/types/ai'

type Request = Parameters<MistralChatClientLike['chat']['complete']>[0]

function clientReturning(content: unknown, requests: Request[] = []): MistralChatClientLike {
  return {
    chat: {
      async complete(request) {
        requests.push(request)
        return { choices: [{ message: { content } }] }
      },
    },
  }
}

const IMAGE = Buffer.from('fake-jpeg')
const VOCABULARY = {
  categories: [{ id: 3, label: 'Gourdes' }],
  materials: [{ id: 7, label: 'Inox' }],
  colors: [{ id: 9, label: 'Bleu' }],
}
const REQUEST = { image: IMAGE, mimeType: 'image/jpeg', locale: 'fr', vocabulary: VOCABULARY }

test.group('MistralImageDescriptionProvider', () => {
  test('envoie l’image en data URL et rend la requête du modèle', async ({ assert }) => {
    const requests: Request[] = []
    const provider = new MistralImageDescriptionProvider(
      clientReturning(JSON.stringify({ query: 'gourde inox isotherme' }), requests)
    )

    const result = await provider.describe(REQUEST)

    assert.deepEqual(result, {
      query: 'gourde inox isotherme',
      categoryId: undefined,
      materialIds: undefined,
      colorIds: undefined,
    })
    const [request] = requests
    assert.include(request.messages[0].content as string, 'code "fr"')
    // La photo, puis le référentiel fermé dans lequel le modèle choisit ses filtres.
    assert.deepEqual(request.messages[1].content, [
      { type: 'image_url', imageUrl: `data:image/jpeg;base64,${IMAGE.toString('base64')}` },
      { type: 'text', text: JSON.stringify({ vocabulary: VOCABULARY }) },
    ])
  })

  test('rend les identifiants de filtres choisis par le modèle, tels quels', async ({ assert }) => {
    const provider = new MistralImageDescriptionProvider(
      clientReturning(
        JSON.stringify({ query: 'gourde', categoryId: 3, materialIds: [7], colorIds: [9, 99] })
      )
    )

    assert.deepEqual(await provider.describe(REQUEST), {
      query: 'gourde',
      categoryId: 3,
      materialIds: [7],
      colorIds: [9, 99],
    })
  })

  test('une réponse qui n’est pas du JSON est rejetée', async ({ assert }) => {
    const provider = new MistralImageDescriptionProvider(clientReturning('une gourde'))
    await assert.rejects(() => provider.describe(REQUEST), /invalid JSON/)
  })

  test('une requête absente ou vide est rejetée', async ({ assert }) => {
    for (const content of [JSON.stringify({}), JSON.stringify({ query: '  ' }), undefined]) {
      const provider = new MistralImageDescriptionProvider(clientReturning(content))
      await assert.rejects(() => provider.describe(REQUEST), /Image description failed/)
    }
  })

  test('une erreur de l’API est rapportée comme un échec de description', async ({ assert }) => {
    const client: MistralChatClientLike = {
      chat: {
        async complete() {
          throw new Error('503 Service Unavailable')
        },
      },
    }
    const provider = new MistralImageDescriptionProvider(client)
    await assert.rejects(() => provider.describe(REQUEST), /503 Service/)
  })
})
