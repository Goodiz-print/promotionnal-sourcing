import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import { CategoryFactory } from '#database/factories/category_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { QuoteFactory } from '#database/factories/quote_factory'
import { RfqFactory } from '#database/factories/rfq_factory'
import { RfqSupplierFactory } from '#database/factories/rfq_supplier_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import RfqService from '#services/rfq_service'
import { createMember } from '#tests/utils/organizations'
import { useDatabase } from '#tests/utils/setup'
import { LIST_PER_PAGE, SUPPLIER_PRODUCTS_PER_PAGE } from '#shared/helpers/pagination'
import type Organization from '#models/organization'

/** Une page pleine plus cinq lignes sur la suivante. */
const TOTAL = LIST_PER_PAGE + 5

async function agency() {
  const org = await OrganizationFactory.create()
  const owner = await createMember(org, 'owner')
  return { org, owner }
}

/** `count` demandes publiées de l'agence, `Demande 00` la plus ancienne. */
async function buyerRfqs(org: Organization, count: number) {
  const base = DateTime.now().minus({ days: count })
  return Promise.all(
    Array.from({ length: count }, (_, index) =>
      RfqFactory.merge({
        buyerOrganizationId: org.id,
        title: `Demande ${String(index).padStart(2, '0')}`,
        status: 'published',
        publishedAt: base.plus({ days: index }),
        createdAt: base.plus({ days: index }),
      }).create()
    )
  )
}

test.group('Listes paginées — demandes acheteur (#339)', (group) => {
  useDatabase(group)

  test('page 1 : une page pleine, page 2 : le reste, sans doublon', async ({ client, assert }) => {
    const { org, owner } = await agency()
    await buyerRfqs(org, TOTAL)

    const first = await client.get('/fr/rfqs').withInertia().loginAs(owner)
    const second = await client.get('/fr/rfqs?page=2').withInertia().loginAs(owner)

    const titles = (response: typeof first) =>
      response.inertiaProps.groups.flatMap((batch: { rfqs: { title: string }[] }) =>
        batch.rfqs.map((rfq) => rfq.title)
      )
    assert.lengthOf(titles(first), LIST_PER_PAGE)
    assert.lengthOf(titles(second), 5)
    assert.lengthOf(new Set([...titles(first), ...titles(second)]), TOTAL)
    assert.deepInclude(first.inertiaProps.meta, { total: TOTAL, currentPage: 1, lastPage: 2 })
    assert.equal(second.inertiaProps.meta.currentPage, 2)
  })

  test('le filtre d’avancement porte sur toutes les pages', async ({ client, assert }) => {
    const { org, owner } = await agency()
    await buyerRfqs(org, TOTAL)
    await RfqFactory.merge({
      buyerOrganizationId: org.id,
      title: 'Clôturée',
      status: 'closed',
      publishedAt: DateTime.now(),
    }).create()

    const response = await client.get('/fr/rfqs?status=closed').withInertia().loginAs(owner)

    assert.equal(response.inertiaProps.meta.total, 1)
    assert.lengthOf(response.inertiaProps.groups, 1)
  })

  test('une page au-delà de la dernière affiche la dernière page', async ({ client, assert }) => {
    const { org, owner } = await agency()
    await buyerRfqs(org, TOTAL)

    const response = await client.get('/fr/rfqs?page=9').withInertia().loginAs(owner)

    response.assertStatus(200)
    assert.equal(response.inertiaProps.meta.currentPage, 2)
    assert.lengthOf(response.inertiaProps.groups, 5)
  })

  test('un numéro de page démesuré ne provoque pas d’erreur', async ({ client, assert }) => {
    const { org, owner } = await agency()
    await buyerRfqs(org, 3)

    const response = await client
      .get('/fr/rfqs?page=99999999999999999999')
      .withInertia()
      .loginAs(owner)

    response.assertStatus(200)
    assert.equal(response.inertiaProps.meta.currentPage, 1)
  })

  test('un lot de panier n’est jamais coupé entre deux pages', async ({ client, assert }) => {
    const { org, owner } = await agency()
    const batchId = '3f2b8c1e-4a5d-4e6f-9a7b-8c9d0e1f2a3b'
    // Le lot est le plus ancien : 20 demandes seules le précèdent, il ouvre la page 2.
    const old = DateTime.now().minus({ years: 1 })
    await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        RfqFactory.merge({
          buyerOrganizationId: org.id,
          title: `Lot ${index}`,
          status: 'published',
          batchId,
          publishedAt: old,
          createdAt: old.plus({ minutes: index }),
        }).create()
      )
    )
    await buyerRfqs(org, LIST_PER_PAGE)

    const first = await client.get('/fr/rfqs').withInertia().loginAs(owner)
    const second = await client.get('/fr/rfqs?page=2').withInertia().loginAs(owner)

    const inFirst = first.inertiaProps.groups.filter(
      (entry: { batchId: string | null }) => entry.batchId === batchId
    )
    assert.lengthOf(first.inertiaProps.groups, LIST_PER_PAGE)
    assert.lengthOf(inFirst, 0)
    assert.lengthOf(second.inertiaProps.groups, 1)
    assert.lengthOf(second.inertiaProps.groups[0].rfqs, 5)
  })

  test('une page invalide revient à la première', async ({ client, assert }) => {
    const { org, owner } = await agency()
    await buyerRfqs(org, 3)

    const response = await client.get('/fr/rfqs?page=abc').withInertia().loginAs(owner)

    assert.equal(response.inertiaProps.meta.currentPage, 1)
    assert.lengthOf(response.inertiaProps.groups, 3)
  })

  test('une agence sans demande : liste vide et une seule page', async ({ client, assert }) => {
    const { owner } = await agency()

    const response = await client.get('/fr/rfqs').withInertia().loginAs(owner)

    assert.lengthOf(response.inertiaProps.groups, 0)
    assert.deepInclude(response.inertiaProps.meta, { total: 0, lastPage: 1 })
  })
})

test.group('Listes paginées — demandes reçues (#339)', (group) => {
  useDatabase(group)

  async function supplierWithRfqs(count: number) {
    const supplier = await OrganizationFactory.apply('supplier').create()
    const owner = await createMember(supplier, 'owner')
    const buyer = await OrganizationFactory.create()
    const rfqs = await buyerRfqs(buyer, count)
    await Promise.all(
      rfqs.map((rfq) =>
        RfqSupplierFactory.merge({
          rfqId: rfq.id,
          supplierOrganizationId: supplier.id,
          status: 'sent',
          sentAt: DateTime.now(),
        }).create()
      )
    )
    return { supplier, owner }
  }

  test('page 1, page 2, la plus récemment publiée en tête', async ({ client, assert }) => {
    const { owner } = await supplierWithRfqs(TOTAL)

    const first = await client.get('/fr/supplier/rfqs').withInertia().loginAs(owner)
    const second = await client.get('/fr/supplier/rfqs?page=2').withInertia().loginAs(owner)

    assert.lengthOf(first.inertiaProps.rfqs.data, LIST_PER_PAGE)
    assert.lengthOf(second.inertiaProps.rfqs.data, 5)
    assert.equal(first.inertiaProps.rfqs.data[0].title, `Demande ${TOTAL - 1}`)
    assert.equal(second.inertiaProps.rfqs.data[4].title, 'Demande 00')
    assert.equal(first.inertiaProps.rfqs.meta.total, TOTAL)
  })

  test('une page au-delà de la dernière affiche la dernière', async ({ client, assert }) => {
    const { owner } = await supplierWithRfqs(TOTAL)

    const response = await client.get('/fr/supplier/rfqs?page=50').withInertia().loginAs(owner)

    assert.equal(response.inertiaProps.rfqs.meta.currentPage, 2)
    assert.lengthOf(response.inertiaProps.rfqs.data, 5)
  })

  test('une organisation sans demande reçue : page vide', async ({ client, assert }) => {
    const supplier = await OrganizationFactory.apply('supplier').create()
    const owner = await createMember(supplier, 'owner')

    const response = await client.get('/fr/supplier/rfqs').withInertia().loginAs(owner)

    assert.lengthOf(response.inertiaProps.rfqs.data, 0)
    assert.deepInclude(response.inertiaProps.rfqs.meta, { total: 0, lastPage: 1 })
  })

  test('le service ne charge jamais plus d’une page', async ({ assert }) => {
    const { supplier } = await supplierWithRfqs(TOTAL)
    const service = await app.container.make(RfqService)

    const page = await service.listForSupplier(supplier.id, {}, 2)

    assert.lengthOf(page.all(), 5)
    assert.equal(page.total, TOTAL)
  })
})

test.group('Listes paginées — devis du fournisseur (#339)', (group) => {
  useDatabase(group)

  async function supplierWithQuotes(count: number) {
    const supplier = await OrganizationFactory.apply('supplier').create()
    const owner = await createMember(supplier, 'owner')
    const buyer = await OrganizationFactory.create()
    const rfqs = await buyerRfqs(buyer, count)
    await Promise.all(
      rfqs.map((rfq) =>
        QuoteFactory.merge({ rfqId: rfq.id, supplierOrganizationId: supplier.id }).create()
      )
    )
    return { supplier, owner }
  }

  test('page 1 puis page 2', async ({ client, assert }) => {
    const { owner } = await supplierWithQuotes(TOTAL)

    const first = await client.get('/fr/supplier/quotes').withInertia().loginAs(owner)
    const second = await client.get('/fr/supplier/quotes?page=2').withInertia().loginAs(owner)

    assert.lengthOf(first.inertiaProps.quotes.data, LIST_PER_PAGE)
    assert.lengthOf(second.inertiaProps.quotes.data, 5)
    assert.deepInclude(first.inertiaProps.quotes.meta, { total: TOTAL, lastPage: 2 })
    assert.property(first.inertiaProps.quotes.data[0], 'rfqTitle')
  })

  test('aucun devis : page vide', async ({ client, assert }) => {
    const supplier = await OrganizationFactory.apply('supplier').create()
    const owner = await createMember(supplier, 'owner')

    const response = await client.get('/fr/supplier/quotes').withInertia().loginAs(owner)

    assert.lengthOf(response.inertiaProps.quotes.data, 0)
    assert.equal(response.inertiaProps.quotes.meta.total, 0)
  })

  test('ne liste jamais les devis d’une autre organisation', async ({ client, assert }) => {
    const { owner } = await supplierWithQuotes(2)
    await supplierWithQuotes(3)

    const response = await client.get('/fr/supplier/quotes').withInertia().loginAs(owner)

    assert.equal(response.inertiaProps.quotes.meta.total, 2)
  })
})

test.group('Listes paginées — produits d’une fiche fournisseur (#339)', (group) => {
  useDatabase(group)

  async function supplierWithProducts(count: number) {
    const organization = await OrganizationFactory.apply('supplier').create()
    const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
    const category = await CategoryFactory.create()
    await ProductFactory.merge({ supplierId: supplier.id, categoryId: category.id }).createMany(
      count
    )
    await ProductFactory.apply('unpublished')
      .merge({ supplierId: supplier.id, categoryId: category.id })
      .create()
    return supplier
  }

  test('page 1 : une page de produits actifs ; page 2 : le reste', async ({ client, assert }) => {
    const total = SUPPLIER_PRODUCTS_PER_PAGE + 3
    const supplier = await supplierWithProducts(total)

    const first = await client.get(`/fr/suppliers/${supplier.slug}`).withInertia()
    const second = await client.get(`/fr/suppliers/${supplier.slug}?page=2`).withInertia()

    first.assertStatus(200)
    assert.lengthOf(first.inertiaProps.products.data, SUPPLIER_PRODUCTS_PER_PAGE)
    assert.lengthOf(second.inertiaProps.products.data, 3)
    // Le produit non publié n'est jamais compté.
    assert.equal(first.inertiaProps.products.meta.total, total)
    assert.notProperty(first.inertiaProps.supplier, 'products')
  })

  test('un fournisseur sans produit : liste vide', async ({ client, assert }) => {
    const supplier = await supplierWithProducts(0)

    const response = await client.get(`/fr/suppliers/${supplier.slug}`).withInertia()

    assert.lengthOf(response.inertiaProps.products.data, 0)
    assert.equal(response.inertiaProps.products.meta.lastPage, 1)
  })
})

test.group('Destinataires proposés dans une demande (#339)', (group) => {
  useDatabase(group)

  test('colonnes explicites : seules celles du sélecteur sont lues', async ({ assert }) => {
    await OrganizationFactory.apply('supplier').create()
    const service = await app.container.make(RfqService)

    const [option] = await service.eligibleSuppliers()

    assert.sameMembers(Object.keys(option.$attributes), ['id', 'name', 'slug', 'logoUrl'])
  })

  test('écarte les organisations non fournisseuses ou archivées', async ({ assert }) => {
    const active = await OrganizationFactory.apply('supplier').create()
    await OrganizationFactory.apply('supplier').apply('archived').create()
    await OrganizationFactory.create()
    const service = await app.container.make(RfqService)

    const options = await service.eligibleSuppliers()

    assert.deepEqual(
      options.map((option) => option.id),
      [active.id]
    )
  })

  test('la recherche par nom atteint les fournisseurs hors plafond', async ({ assert }) => {
    await OrganizationFactory.apply('supplier').merge({ name: 'Textiles du Nord' }).create()
    const target = await OrganizationFactory.apply('supplier')
      .merge({ name: 'Zeta Goodies' })
      .create()
    const service = await app.container.make(RfqService)

    const options = await service.eligibleSuppliers({ search: 'zeta' })

    assert.deepEqual(
      options.map((option) => option.id),
      [target.id]
    )
  })

  test('la recherche neutralise les jokers LIKE', async ({ assert }) => {
    await OrganizationFactory.apply('supplier').merge({ name: 'Textiles du Nord' }).create()
    const service = await app.container.make(RfqService)

    assert.lengthOf(await service.eligibleSuppliers({ search: '%' }), 0)
  })

  test('ajoute un fournisseur présélectionné absent de la liste', async ({ assert }) => {
    const first = await OrganizationFactory.apply('supplier').merge({ name: 'A' }).create()
    const service = await app.container.make(RfqService)

    const options = await service.eligibleSuppliers({ include: [first.id, 999_999] })

    assert.deepEqual(
      options.map((option) => option.id),
      [first.id]
    )
  })
})
