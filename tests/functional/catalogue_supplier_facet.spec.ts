import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import Organization from '#models/organization'
import Product from '#models/product'
import Supplier from '#models/supplier'
import { ModerationDecisionFactory } from '#database/factories/moderation_decision_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import CatalogueSupplierFacetService from '#services/catalogue_supplier_facet_service'
import SearchReferenceService from '#services/search/search_reference_service'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'
import { SUPPLIER_FACET_FIELD } from '#shared/types/search'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { useDatabase } from '#tests/utils/setup'

/**
 * Facette « Fournisseur » du catalogue : compteurs issus du moteur
 * (`facetDistribution` sur `supplierId`), noms lus en base pour les seules
 * fiches publiées, repli sans compteur si le moteur est indisponible. Seed
 * `full` : EuroGoods, Nordic Promo, Iberia Gifts.
 */
async function supplier(slug: string): Promise<Supplier> {
  return Supplier.findByOrFail('slug', slug)
}

async function archive(seeded: Supplier): Promise<void> {
  await Organization.query()
    .where('id', seeded.organizationId!)
    .update({ archivedAt: DateTime.now().toSQL() })
}

test.group('Facette fournisseur du catalogue', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine(true)
    return () => handle.restore()
  })

  async function facet(filters: ProductDirectoryFilters = EMPTY_CATALOGUE_FILTERS) {
    const service = await app.container.make(CatalogueSupplierFacetService)
    return service.forCatalogue(filters, 'fr')
  }

  test('propose les fournisseurs comptés par le moteur, du plus fourni au moins fourni', async ({
    assert,
  }) => {
    const [euro, nordic] = await Promise.all([supplier('eurogoods'), supplier('nordic-promo')])
    handle.engine.distribution = {
      [SUPPLIER_FACET_FIELD]: { [euro.id]: 2, [nordic.id]: 5 },
    }

    const bar = await facet()

    assert.isTrue(bar.hasCounts)
    assert.deepEqual(bar.suppliers, [
      { id: nordic.id, name: 'Nordic Promo', count: 5 },
      { id: euro.id, name: 'EuroGoods', count: 2 },
    ])
  })

  test('la distribution est cadrée par les autres filtres, sans les fournisseurs cochés', async ({
    assert,
  }) => {
    const euro = await supplier('eurogoods')

    await facet({
      ...EMPTY_CATALOGUE_FILTERS,
      search: ' crayon ',
      ecoOnly: true,
      supplierIds: [euro.id],
    })

    const request = handle.engine.facetRequests.at(-1)!
    assert.equal(request.query, 'crayon')
    assert.deepEqual(request.facets, [SUPPLIER_FACET_FIELD])
    assert.isTrue(request.filter?.isEco)
    assert.isUndefined(request.filter?.supplierIds)
  })

  test('un fournisseur coché reste proposé, même sans produit correspondant', async ({
    assert,
  }) => {
    const [euro, iberia] = await Promise.all([supplier('eurogoods'), supplier('iberia-gifts')])
    handle.engine.distribution = { [SUPPLIER_FACET_FIELD]: { [euro.id]: 3 } }

    const bar = await facet({ ...EMPTY_CATALOGUE_FILTERS, supplierIds: [iberia.id] })

    assert.deepEqual(bar.suppliers, [
      { id: euro.id, name: 'EuroGoods', count: 3 },
      { id: iberia.id, name: 'Iberia Gifts', count: 0 },
    ])
  })

  test('une fiche masquée ou inconnue comptée par un index en retard n’est jamais nommée', async ({
    assert,
  }) => {
    const [euro, nordic] = await Promise.all([supplier('eurogoods'), supplier('nordic-promo')])
    const unlinked = await SupplierFactory.create()
    await archive(nordic)
    handle.engine.distribution = {
      [SUPPLIER_FACET_FIELD]: { [euro.id]: 1, [nordic.id]: 9, [unlinked.id]: 4, 999999: 2 },
    }

    const bar = await facet()

    assert.deepEqual(bar.suppliers, [{ id: euro.id, name: 'EuroGoods', count: 1 }])
  })

  test('moteur injoignable : fournisseurs publiés qui ont un produit actif, sans compteur', async ({
    assert,
  }) => {
    const iberia = await supplier('iberia-gifts')
    await Product.query().where('supplierId', iberia.id).update({ isActive: false })
    await SupplierFactory.create()
    handle.engine.distribution = new Error('unreachable')

    const bar = await facet()

    assert.isFalse(bar.hasCounts)
    assert.deepEqual(
      bar.suppliers.map((entry) => [entry.name, entry.count]),
      [
        ['EuroGoods', null],
        ['Nordic Promo', null],
      ]
    )
  })

  test('moteur inerte : pas de distribution demandée, le fournisseur coché reste listé', async ({
    assert,
  }) => {
    handle.restore()
    handle = installFakeEngine(false)
    const iberia = await supplier('iberia-gifts')
    await Product.query().where('supplierId', iberia.id).update({ isActive: false })

    const bar = await facet({ ...EMPTY_CATALOGUE_FILTERS, supplierIds: [iberia.id] })

    assert.lengthOf(handle.engine.facetRequests, 0)
    assert.includeMembers(
      bar.suppliers.map((entry) => entry.name),
      ['EuroGoods', 'Nordic Promo', 'Iberia Gifts']
    )
  })
})

test.group('Référentiel de recherche — noms des fournisseurs', (group) => {
  useDatabase(group, { seed: 'full' })

  const reference = () => app.container.make(SearchReferenceService)

  test('supplierNames : nom dans la langue, sinon première langue, sinon slug', async ({
    assert,
  }) => {
    const euro = await supplier('eurogoods')
    const organizationId = euro.organizationId!
    const bare = await SupplierFactory.merge({ organizationId, slug: 'sans-nom' }).create()

    const service = await reference()
    const names = await service.supplierNames('de', { ids: [euro.id, bare.id] })

    assert.deepEqual(names, { [euro.id]: 'EuroGoods', [bare.id]: 'sans-nom' })
  })

  test('supplierNames : fiche d’une organisation archivée, ou sans organisation, non nommée', async ({
    assert,
  }) => {
    const [euro, nordic] = await Promise.all([supplier('eurogoods'), supplier('nordic-promo')])
    const unlinked = await SupplierFactory.create()
    await archive(nordic)

    const service = await reference()
    const names = await service.supplierNames('fr', { ids: [euro.id, nordic.id, unlinked.id] })

    assert.deepEqual(names, { [euro.id]: 'EuroGoods' })
    assert.deepEqual(await service.supplierNames('fr', { ids: [] }), {})
  })

  test('supplierNames : fiche d’une organisation rejetée non nommée', async ({ assert }) => {
    const [euro, nordic] = await Promise.all([supplier('eurogoods'), supplier('nordic-promo')])
    await ModerationDecisionFactory.apply('rejected')
      .apply('organization')
      .merge({ targetId: nordic.organizationId! })
      .create()

    const service = await reference()
    const names = await service.supplierNames('fr', { ids: [euro.id, nordic.id] })

    assert.deepEqual(names, { [euro.id]: 'EuroGoods' })
  })

  test('labels et chips : le fournisseur filtré a sa pastille libellée', async ({ assert }) => {
    const euro = await supplier('eurogoods')
    const filters = { ...EMPTY_CATALOGUE_FILTERS, supplierIds: [euro.id, 999999] }

    const service = await reference()
    const chips = await service.chips(filters, 'fr')

    assert.deepEqual(
      chips.map((chip) => [chip.kind, chip.param, chip.value, chip.label]),
      [
        ['supplier', 'supplierIds', String(euro.id), 'EuroGoods'],
        ['supplier', 'supplierIds', '999999', null],
      ]
    )
  })
})
