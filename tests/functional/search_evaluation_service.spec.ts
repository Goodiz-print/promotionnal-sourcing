import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import AttributeValue from '#models/attribute_value'
import Category from '#models/category'
import Product from '#models/product'
import { REFERENCE_QUERIES } from '#services/search/reference_queries'
import SearchEvaluationService from '#services/search/search_evaluation_service'
import type { ReferenceQuery } from '#shared/types/search'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { useDatabase } from '#tests/utils/setup'

/**
 * Jeu de requêtes de référence : traduction d'une requête en recherche du
 * catalogue (zone de provenance, valeurs désignées par attribut + valeur). Le
 * moteur est un double ; le jeu réel est rejoué par `search_reference.spec.ts`.
 */
const QUERY: ReferenceQuery = {
  id: 'spec',
  kind: 'criteria',
  query: 'crayon',
  category: 'crayon',
  originZones: ['europe'],
  attributes: [
    { attribute: 'color', value: 'blue' },
    { attribute: 'material', value: 'wood' },
  ],
  expected: ['crayon-hb-bleu'],
}

test.group('Jeu de référence — traduction des requêtes', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine(true)
    return () => handle.restore()
  })

  const service = () => app.container.make(SearchEvaluationService)

  test('zone et valeurs « attribut + valeur » deviennent le filtre résolu du moteur', async ({
    assert,
  }) => {
    const [blue, wood] = [
      await AttributeValue.findByOrFail('slug', 'blue'),
      await AttributeValue.findByOrFail('slug', 'wood'),
    ]
    const crayon = await Category.findByOrFail('slug', 'crayon')
    const expected = await Product.findByOrFail('slug', 'crayon-hb-bleu')
    handle.engine.hits = { ids: [expected.id], total: 1 }

    const evaluation = await service()
    const report = await evaluation.evaluate([QUERY])

    assert.equal(report.results[0].status, 'passed')
    const { filter } = handle.engine.requests[0]
    assert.include(filter.categoryIds, crayon.id)
    assert.deepEqual(filter.color, { familyIds: [blue.id], shadeIds: [] })
    assert.deepEqual(filter.attributeGroups, [
      { slug: 'material', mode: 'any', valueIds: [wood.id] },
    ])
    // « Europe » inclut la France.
    assert.deepEqual(filter.originZones, ['europe', 'france'])
  })

  test('une valeur désignée sous le mauvais attribut fait échouer l’évaluation', async ({
    assert,
  }) => {
    const evaluation = await service()

    await assert.rejects(() =>
      evaluation.evaluate([{ ...QUERY, attributes: [{ attribute: 'material', value: 'blue' }] }])
    )
  })

  test('le jeu versionné ne désigne que des valeurs et des zones du référentiel', async ({
    assert,
  }) => {
    const designated = REFERENCE_QUERIES.flatMap((query) => query.attributes ?? [])
    const rows = await AttributeValue.query().preload('attribute')
    const known = new Set(rows.map((row) => `${row.attribute.slug}:${row.slug}`))

    assert.isAbove(designated.length, 0)
    assert.deepEqual(
      designated.filter(({ attribute, value }) => !known.has(`${attribute}:${value}`)),
      []
    )
    assert.isTrue(REFERENCE_QUERIES.every((query) => !('madeInEurope' in query)))
  })
})
