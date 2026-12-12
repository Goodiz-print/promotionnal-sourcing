import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import Category from '#models/category'
import Certification from '#models/certification'
import CatalogueFacetCountService from '#services/catalogue_facet_count_service'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import {
  CATEGORY_FACET_FIELD,
  CERTIFICATION_FACET_FIELD,
  MOQ_FACET_FIELD,
  ORIGIN_FACET_FIELD,
  PRICE_FACET_FIELD,
  STOCK_FACET_FIELD,
  SUPPLIER_FACET_FIELD,
  facetField,
} from '#shared/types/search'
import type { ProductDirectoryFilters } from '#shared/types/product'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { useDatabase } from '#tests/utils/setup'

/**
 * Comptage des facettes du catalogue (ADR 0009) : un appel groupé pour les
 * facettes sans sélection en OU, un appel par facette en OU filtrée (sans sa
 * propre sélection), une facette en ET comptée avec sa sélection, et repli sans
 * compteur quand le moteur est indisponible.
 */
async function valueId(attributeSlug: string, valueSlug: string): Promise<number> {
  const row = await db
    .from('attribute_values')
    .join('attributes', 'attributes.id', 'attribute_values.attribute_id')
    .where('attributes.slug', attributeSlug)
    .where('attribute_values.slug', valueSlug)
    .select('attribute_values.id')
    .firstOrFail()
  return row.id
}

const TRANSVERSE_FIELDS = [
  CATEGORY_FACET_FIELD,
  ORIGIN_FACET_FIELD,
  PRICE_FACET_FIELD,
  MOQ_FACET_FIELD,
  SUPPLIER_FACET_FIELD,
  CERTIFICATION_FACET_FIELD,
]

const COMMON_FIELDS = ['color', 'color-shade', 'material'].map(facetField)

test.group('Comptage des facettes du catalogue', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine(true)
    return () => handle.restore()
  })

  const service = () => app.container.make(CatalogueFacetCountService)

  async function facets(filters: Partial<ProductDirectoryFilters> = {}) {
    const counts = await service()
    return counts.forCatalogue({ ...EMPTY_CATALOGUE_FILTERS, ...filters }, 'fr')
  }

  test('sans filtre : un seul appel groupé, tous champs réunis, sans le stock', async ({
    assert,
  }) => {
    await facets({ search: ' mug ' })

    assert.lengthOf(handle.engine.facetRequests, 1)
    const [request] = handle.engine.facetRequests
    assert.equal(request.query, 'mug')
    assert.sameMembers(request.facets, [...TRANSVERSE_FIELDS, ...COMMON_FIELDS])
    assert.notInclude(request.facets, STOCK_FACET_FIELD)
    assert.deepEqual(request.filter?.categoryIds, [])
  })

  test('avec catégorie : les attributs de la catégorie sont comptés, chaque champ une seule fois', async ({
    assert,
  }) => {
    const category = await Category.findByOrFail('slug', 'casquettes-chapeaux-casquettes')

    const result = await facets({ categoryId: category.id })

    const requested = handle.engine.facetRequests.flatMap((request) => request.facets)
    assert.includeMembers(requested, [facetField('cap-panels'), ...COMMON_FIELDS])
    assert.lengthOf(requested, new Set(requested).size)
    assert.includeMembers(
      result.facetBar.attributes.map((attribute) => attribute.slug),
      ['cap-panels']
    )
  })

  test('facette en OU filtrée : comptée à part, sans sa sélection, avec les autres filtres', async ({
    assert,
  }) => {
    const [blue, cotton] = [await valueId('color', 'blue'), await valueId('material', 'cotton')]

    await facets({ attributeValueIds: [blue, cotton], originZones: ['europe'], ecoOnly: true })

    const requestOf = (field: string) =>
      handle.engine.facetRequests.find((request) => request.facets.includes(field))!
    // Appel groupé + couleur + matière + provenance.
    assert.lengthOf(handle.engine.facetRequests, 4)

    const color = requestOf(facetField('color'))
    assert.sameMembers(color.facets, [facetField('color'), facetField('color-shade')])
    assert.isNull(color.filter?.color)
    assert.deepEqual(color.filter?.attributeGroups, [
      { slug: 'material', mode: 'any', valueIds: [cotton] },
    ])
    assert.deepEqual(color.filter?.originZones, ['europe', 'france'])
    assert.isTrue(color.filter?.isEco)

    const material = requestOf(facetField('material'))
    assert.deepEqual(material.filter?.attributeGroups, [])
    assert.deepEqual(material.filter?.color, { familyIds: [blue], shadeIds: [] })

    const origin = requestOf(ORIGIN_FACET_FIELD)
    assert.deepEqual(origin.filter?.originZones, [])
    assert.deepEqual(origin.filter?.color, { familyIds: [blue], shadeIds: [] })

    // L'appel groupé porte tous les filtres.
    const grouped = requestOf(CERTIFICATION_FACET_FIELD)
    assert.deepEqual(grouped.filter?.originZones, ['europe', 'france'])
    assert.deepEqual(grouped.filter?.color, { familyIds: [blue], shadeIds: [] })
  })

  test('prix et quantité minimum : chaque facette perd sa propre sélection', async ({ assert }) => {
    await facets({ priceBuckets: [1], priceFrom: 1, priceMax: 4, moqMax: 100 })

    const requestOf = (field: string) =>
      handle.engine.facetRequests.find((request) => request.facets.includes(field))!
    const price = requestOf(PRICE_FACET_FIELD)
    assert.deepEqual(price.facets, [PRICE_FACET_FIELD])
    assert.deepEqual(price.filter?.priceRanges, [])
    assert.isNull(price.filter?.priceFrom)
    assert.isNull(price.filter?.priceMax)
    assert.equal(price.filter?.moqMax, 100)

    const moq = requestOf(MOQ_FACET_FIELD)
    assert.isNull(moq.filter?.moqMax)
    assert.equal(moq.filter?.priceMax, 4)
  })

  test('certifications (en ET) : comptées avec leur sélection, dans l’appel groupé', async ({
    assert,
  }) => {
    const gots = await Certification.findByOrFail('slug', 'gots')

    await facets({ certificationIds: [gots.id] })

    assert.lengthOf(handle.engine.facetRequests, 1)
    assert.deepEqual(handle.engine.facetRequests[0].filter?.certificationIds, [gots.id])
  })

  test('met en forme toutes les barres à partir des distributions', async ({ assert }) => {
    const [blue, gots] = [
      await valueId('color', 'blue'),
      await Certification.findByOrFail('slug', 'gots'),
    ]
    const parent = await Category.query().whereNull('parentId').has('children').firstOrFail()
    const child = await Category.query().where('parentId', parent.id).firstOrFail()
    handle.engine.distribution = {
      [CATEGORY_FACET_FIELD]: { [parent.id]: 1, [child.id]: 2 },
      [ORIGIN_FACET_FIELD]: { france: 2, europe: 3 },
      [PRICE_FACET_FIELD]: { '0.5': 4 },
      [MOQ_FACET_FIELD]: { 25: 3, 500: 1 },
      [CERTIFICATION_FACET_FIELD]: { [gots.id]: 5 },
      [facetField('color')]: { [blue]: 6 },
    }

    const result = await facets()

    assert.equal(result.categoryFacet.counts[String(parent.id)], 3)
    assert.equal(result.categoryFacet.counts[String(child.id)], 2)
    assert.deepEqual(result.enumFacets.origin.counts, { france: 2, europe: 5, other: 0 })
    assert.isFalse(result.enumFacets.stock.hasCounts)
    assert.equal(result.numericFacets.price.buckets[0].count, 4)
    assert.deepEqual(
      result.numericFacets.moq.thresholds.map((threshold) => threshold.count),
      [3, 3, 3, 3, 4, 4]
    )
    assert.equal(result.certificationFacet.certifications.find((c) => c.id === gots.id)!.count, 5)
    assert.isTrue(result.supplierFacet.hasCounts)
    const color = result.commonFacetBar.attributes.find((attribute) => attribute.slug === 'color')!
    assert.equal(color.values.find((value) => value.id === blue)!.count, 6)
    assert.isTrue(result.commonFacetBar.hasCounts)
    // Sans catégorie : aucun filtre propre à une catégorie.
    assert.deepEqual(result.facetBar, { attributes: [], hasCounts: false })
  })

  test('moteur inerte : aucun appel, aucune barre n’a de compteur', async ({ assert }) => {
    handle.restore()
    handle = installFakeEngine(false)

    const result = await facets()

    assert.lengthOf(handle.engine.facetRequests, 0)
    assert.isFalse(result.categoryFacet.hasCounts)
    assert.isFalse(result.commonFacetBar.hasCounts)
    assert.isFalse(result.certificationFacet.hasCounts)
    assert.isFalse(result.supplierFacet.hasCounts)
    assert.isFalse(result.numericFacets.price.hasCounts)
    assert.isFalse(result.enumFacets.origin.hasCounts)
    // Les options restent proposées, sans compteur.
    const color = result.commonFacetBar.attributes.find((attribute) => attribute.slug === 'color')!
    assert.isTrue(color.values.every((value) => value.count === null))
    assert.isAbove(result.certificationFacet.certifications.length, 0)
  })

  test('moteur injoignable : repli sans compteur, pas d’échec', async ({ assert }) => {
    handle.engine.distribution = new Error('meili down')

    const result = await facets({ originZones: ['france'] })

    assert.isFalse(result.enumFacets.origin.hasCounts)
    assert.isFalse(result.numericFacets.moq.hasCounts)
    assert.isAbove(result.commonFacetBar.attributes.length, 0)
  })

  test('distribution : `null` moteur inerte, sinon les champs demandés fusionnés', async ({
    assert,
  }) => {
    handle.engine.distribution = { [ORIGIN_FACET_FIELD]: { france: 1 } }
    const counts = await service()

    assert.deepEqual(await counts.distribution(EMPTY_CATALOGUE_FILTERS, []), {
      [ORIGIN_FACET_FIELD]: { france: 1 },
    })
    assert.deepEqual(handle.engine.facetRequests[0].facets, TRANSVERSE_FIELDS)

    handle.restore()
    handle = installFakeEngine(false)
    const inert = await service()
    assert.isNull(await inert.distribution(EMPTY_CATALOGUE_FILTERS, ['material']))
  })
})
