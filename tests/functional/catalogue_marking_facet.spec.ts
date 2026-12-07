import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import MarkingTechnique from '#models/marking_technique'
import CatalogueMarkingFacetService from '#services/catalogue_marking_facet_service'
import { MARKING_TECHNIQUE_FACET_FIELD } from '#shared/types/search'
import type { ProductDirectoryFilters } from '#shared/types/product'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { useDatabase } from '#tests/utils/setup'

/**
 * Barre de filtres techniques de marquage : transverse aux categories,
 * compteurs issus de la distribution de facettes du moteur
 * (`facetDistribution` sur `markingTechniqueIds`), repli sans compteur si le
 * moteur est indisponible.
 */
const NO_FILTERS: ProductDirectoryFilters = {
  search: null,
  categoryId: null,
  madeInEurope: false,
  attributeValueIds: [],
  certificationIds: [],
  markingTechniqueIds: [],
  supplierIds: [],
  originZones: [],
  stockStatuses: [],
  priceBuckets: [],
  moqBuckets: [],
  attributeRanges: [],
  newOnly: false,
  ecoOnly: false,
  priceMax: null,
  moqMax: null,
  leadTimeMax: null,
  imageSearchId: null,
  expandedFrom: null,
}

test.group('Barre de filtres techniques de marquage', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine(true)
    return () => handle.restore()
  })

  async function service() {
    return app.container.make(CatalogueMarkingFacetService)
  }

  test('expose le referentiel des techniques, groupees par famille via leur colonne', async ({
    assert,
  }) => {
    const svc = await service()
    const bar = await svc.forCatalogue(NO_FILTERS)

    // Le referentiel ferme est renvoye en entier (~18 techniques), avec slug + famille.
    assert.isAbove(bar.techniques.length, 5)
    const technique = bar.techniques[0]
    assert.property(technique, 'id')
    assert.property(technique, 'slug')
    assert.property(technique, 'name')
    assert.property(technique, 'family')
    assert.property(technique, 'count')
  })

  test('fusionne les compteurs de la distribution dans les techniques', async ({ assert }) => {
    const technique1 = await MarkingTechnique.firstOrFail()
    const technique2 = await MarkingTechnique.query().whereNot('id', technique1.id).firstOrFail()
    handle.engine.distribution = {
      [MARKING_TECHNIQUE_FACET_FIELD]: { [String(technique1.id)]: 7 },
    }

    const svc = await service()
    const bar = await svc.forCatalogue(NO_FILTERS)

    assert.isTrue(bar.hasCounts)
    assert.equal(bar.techniques.find((t) => t.id === technique1.id)!.count, 7)
    // Une technique absente de la distribution est a 0 (masquee cote UI).
    assert.equal(bar.techniques.find((t) => t.id === technique2.id)!.count, 0)

    // La facette demandee est le champ plat `markingTechniqueIds`.
    const [request] = handle.engine.facetRequests
    assert.deepEqual(request.facets, [MARKING_TECHNIQUE_FACET_FIELD])
  })

  test('la distribution exclut les techniques deja cochees de son filtre de cadrage', async ({
    assert,
  }) => {
    const technique = await MarkingTechnique.firstOrFail()

    const svc = await service()
    await svc.forCatalogue({
      ...NO_FILTERS,
      categoryId: 1,
      markingTechniqueIds: [technique.id],
    })

    const [request] = handle.engine.facetRequests
    // Le cadrage garde la categorie mais pas les techniques cochees : une technique
    // cochee garde ainsi un compteur, et les autres restent non nulles.
    assert.equal(request.filter.categoryId, 1)
    assert.isUndefined(request.filter.markingTechniqueIds)
  })

  test('la distribution inclut les certifications cochees dans son filtre de cadrage', async ({
    assert,
  }) => {
    const svc = await service()
    await svc.forCatalogue({
      ...NO_FILTERS,
      certificationIds: [42],
    })

    const [request] = handle.engine.facetRequests
    // La barre des techniques de marquage est cadree par les certifications selectionnees.
    assert.deepEqual(request.filter.certificationIds, [42])
  })

  test('moteur inerte : techniques renvoyees sans compteur (count null)', async ({ assert }) => {
    handle.restore()
    handle = installFakeEngine(false)

    const svc = await service()
    const bar = await svc.forCatalogue(NO_FILTERS)

    assert.isFalse(bar.hasCounts)
    assert.isAbove(bar.techniques.length, 0)
    assert.isTrue(bar.techniques.every((technique) => technique.count === null))
    assert.lengthOf(handle.engine.facetRequests, 0)
  })

  test("moteur injoignable : repli sans compteur, pas d'echec", async ({ assert }) => {
    handle.engine.distribution = new Error('meili down')

    const svc = await service()
    const bar = await svc.forCatalogue(NO_FILTERS)

    assert.isFalse(bar.hasCounts)
    assert.isAbove(bar.techniques.length, 0)
  })
})
