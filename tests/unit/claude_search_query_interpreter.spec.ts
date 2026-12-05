import { test } from '@japa/runner'
import aiConfig from '#config/ai'
import { SearchInterpretationFailedError } from '#exceptions/search_errors'
import ClaudeSearchQueryInterpreter from '#services/search/query_interpreter/claude_search_query_interpreter'
import { interpretationSchema } from '#shared/helpers/search_interpretation'
import type { SearchInterpretationRequest } from '#shared/types/search_interpretation'
import { fakeClaudeClient, type FakeClaudeReply } from '#tests/utils/fake_claude_client'
import { rawInterpretation } from '#tests/utils/fake_search_query_interpreter'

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

const interpretWith = (reply: FakeClaudeReply | Error) =>
  new ClaudeSearchQueryInterpreter(fakeClaudeClient(reply).client).interpret(REQUEST)

test.group('ClaudeSearchQueryInterpreter', () => {
  test('demande une sortie structurée et rend la réponse brute du modèle', async ({ assert }) => {
    const raw = rawInterpretation({ term: 'mug céramique', categoryId: 1, priceMax: 2 })
    const { client, requests, requestOptions } = fakeClaudeClient({
      text: JSON.stringify(raw),
      leadingBlocks: [{ type: 'thinking' }],
      inputTokens: 210,
      outputTokens: 40,
    })
    const usage = { promptTokens: 0, completionTokens: 0 }
    const controller = new AbortController()

    const result = await new ClaudeSearchQueryInterpreter(client).interpret(
      { ...REQUEST, signal: controller.signal },
      usage
    )

    assert.deepEqual(result, raw)
    assert.deepEqual(usage, { promptTokens: 210, completionTokens: 40 })
    const [request] = requests
    assert.equal(request.model, aiConfig.search.model)
    assert.equal(request.max_tokens, aiConfig.search.maxTokens)
    assert.include(request.system as string, 'code "fr"')
    assert.deepEqual(request.output_config, {
      effort: 'low',
      format: { type: 'json_schema', schema: interpretationSchema() },
    })
    // La phrase et le référentiel partent dans le message utilisateur, en JSON.
    assert.deepEqual(JSON.parse(request.messages[0].content as string), {
      query: REQUEST.query,
      vocabulary: REQUEST.vocabulary,
    })
    // Requête HTTP de l'acheteur en attente : délai court, aucun réessai, interruptible.
    assert.deepEqual(requestOptions, [
      { timeout: aiConfig.search.timeoutMs, maxRetries: 0, signal: controller.signal },
    ])
    assert.isAtMost(aiConfig.search.timeoutMs, 3000)
  })

  test('expose le modèle configuré', ({ assert }) => {
    const interpreter = new ClaudeSearchQueryInterpreter(fakeClaudeClient().client)
    assert.equal(interpreter.model, aiConfig.search.model)
  })

  test('une erreur d’API devient un échec d’interprétation', async ({ assert }) => {
    await assert.rejects(() => interpretWith(new Error('overloaded')), /overloaded/)
    const error = await interpretWith(new Error('overloaded')).catch((caught: unknown) => caught)
    assert.instanceOf(error, SearchInterpretationFailedError)
  })

  test('refus du modèle', async ({ assert }) => {
    await assert.rejects(() => interpretWith({ stopReason: 'refusal' }), /refusal/)
  })

  test('réponse tronquée par le plafond de sortie', async ({ assert }) => {
    await assert.rejects(
      () => interpretWith({ text: '{"term": "mu', stopReason: 'max_tokens' }),
      /truncated/
    )
  })

  test('réponse vide ou qui n’est pas du JSON', async ({ assert }) => {
    await assert.rejects(() => interpretWith({}), /invalid JSON/)
    await assert.rejects(() => interpretWith({ text: 'voici les filtres' }), /invalid JSON/)
  })
})
