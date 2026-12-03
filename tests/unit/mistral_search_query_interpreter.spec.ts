import { test } from '@japa/runner'
import aiConfig from '#config/ai'
import { SearchInterpretationFailedError } from '#exceptions/search_errors'
import MistralSearchQueryInterpreter from '#services/search/query_interpreter/mistral_search_query_interpreter'
import { interpretationSchema } from '#shared/helpers/search_interpretation'
import type { MistralChatClientLike } from '#shared/types/ai'
import type { SearchInterpretationRequest } from '#shared/types/search_interpretation'
import { rawInterpretation } from '#tests/utils/fake_search_query_interpreter'

type Complete = MistralChatClientLike['chat']['complete']
type Call = { request: Parameters<Complete>[0]; options: Parameters<Complete>[1] }
type Reply = Awaited<ReturnType<Complete>>

function clientReturning(reply: Reply | Error, calls: Call[] = []): MistralChatClientLike {
  return {
    chat: {
      async complete(request, options) {
        calls.push({ request, options })
        if (reply instanceof Error) throw reply
        return reply
      },
    },
  }
}

const replyWith = (content: unknown, finishReason: unknown = 'stop'): Reply => ({
  choices: [{ message: { content }, finishReason }],
  usage: { promptTokens: 180, completionTokens: 35 },
})

const REQUEST: SearchInterpretationRequest = {
  query: 'mug céramique moins de 2 €',
  locale: 'fr',
  vocabulary: {
    categories: [{ id: 1, label: 'Mugs' }],
    materials: [],
    colors: [],
    certifications: [],
    markingTechniques: [],
    originZones: ['france', 'europe', 'other'],
  },
}

test.group('MistralSearchQueryInterpreter', () => {
  test('demande une sortie structurée stricte et rend la réponse brute', async ({ assert }) => {
    const raw = rawInterpretation({ term: 'mug céramique', priceMax: 2 })
    const calls: Call[] = []
    const usage = { promptTokens: 0, completionTokens: 0 }
    const controller = new AbortController()
    const interpreter = new MistralSearchQueryInterpreter(
      clientReturning(replyWith(JSON.stringify(raw)), calls)
    )

    const result = await interpreter.interpret({ ...REQUEST, signal: controller.signal }, usage)

    assert.deepEqual(result, raw)
    assert.deepEqual(usage, { promptTokens: 180, completionTokens: 35 })
    const [{ request, options }] = calls
    assert.equal(request.model, aiConfig.search.model)
    assert.equal(request.temperature, 0)
    assert.equal(request.maxTokens, aiConfig.search.maxTokens)
    assert.deepEqual(request.responseFormat, {
      type: 'json_schema',
      jsonSchema: {
        name: 'search_interpretation',
        schemaDefinition: interpretationSchema(),
        strict: true,
      },
    })
    assert.equal(request.messages[0].role, 'system')
    assert.include(request.messages[0].content as string, 'code "fr"')
    assert.deepEqual(JSON.parse(request.messages[1].content as string), {
      query: REQUEST.query,
      vocabulary: REQUEST.vocabulary,
    })
    // Requête HTTP de l'acheteur en attente : délai court, interruptible.
    assert.deepEqual(options, { timeoutMs: aiConfig.search.timeoutMs, signal: controller.signal })
  })

  test('sans compteur de tokens dans la réponse : zéro', async ({ assert }) => {
    const usage = { promptTokens: 9, completionTokens: 9 }
    const reply = { choices: [{ message: { content: '{}' } }] }
    await new MistralSearchQueryInterpreter(clientReturning(reply)).interpret(REQUEST, usage)
    assert.deepEqual(usage, { promptTokens: 0, completionTokens: 0 })
  })

  test('une erreur d’API devient un échec d’interprétation', async ({ assert }) => {
    const interpreter = new MistralSearchQueryInterpreter(clientReturning(new Error('429')))
    const error = await interpreter.interpret(REQUEST).catch((caught: unknown) => caught)
    assert.instanceOf(error, SearchInterpretationFailedError)
    assert.match((error as Error).message, /429/)
  })

  test('réponse tronquée, vide ou qui n’est pas du JSON', async ({ assert }) => {
    const interpretWith = (reply: Reply) =>
      new MistralSearchQueryInterpreter(clientReturning(reply)).interpret(REQUEST)

    await assert.rejects(() => interpretWith(replyWith('{"term": "mu', 'length')), /truncated/)
    await assert.rejects(() => interpretWith(replyWith(null)), /empty response/)
    await assert.rejects(() => interpretWith({ choices: [] }), /empty response/)
    await assert.rejects(() => interpretWith(replyWith('voici les filtres')), /invalid JSON/)
  })
})
