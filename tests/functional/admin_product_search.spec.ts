import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import ace from '@adonisjs/core/services/ace'
import emitter from '@adonisjs/core/services/emitter'
import searchConfig from '#config/search'
import { UserFactory } from '#database/factories/user_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import { ProductVariantFactory } from '#database/factories/product_variant_factory'
import ProductChanged from '#events/product_changed'
import AdminProductIndexService from '#services/admin_product_index_service'
import AdminProductService from '#services/admin_product_service'
import SearchReindexAdmin from '../../commands/search_reindex_admin.js'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { useDatabase } from '#tests/utils/setup'
import { ADMIN_PRODUCT_SEARCH_MAX_HITS } from '#shared/types/admin_product'
import type { Group } from '@japa/runner/core'

/**
 * Recherche produit du back-office (#340) : index admin Meilisearch (moteur
 * factice), nom d'organisation cherché dans PostgreSQL, repli `ILIKE` quand
 * l'index ne répond pas.
 */
function useFakeEngines(group: Group, enabled = true) {
  const state = {} as FakeEngineHandle
  group.each.setup(() => {
    const handle = installFakeEngine(enabled)
    Object.assign(state, handle)
    return () => handle.restore()
  })
  return state
}

async function makeProduct() {
  const supplier = await SupplierFactory.create()
  const category = await CategoryFactory.create()
  return ProductFactory.merge({ supplierId: supplier.id, categoryId: category.id }).create()
}

async function listSlugs(search: string, overrides: { visibility?: 'unpublished' } = {}) {
  const service = await app.container.make(AdminProductService)
  const { paginator } = await service.list({
    search,
    supplierId: null,
    categoryId: null,
    visibility: overrides.visibility ?? null,
    quality: null,
    page: 1,
    perPage: 25,
    locale: 'fr',
  })
  return paginator.all().map((product) => product.slug)
}

test.group('Recherche admin — synchronisation de l’index (#340)', (group) => {
  useDatabase(group)
  const fake = useFakeEngines(group)

  test('sync indexe tout produit, publié ou non, avec ses noms et SKU', async ({ assert }) => {
    const product = await ProductFactory.with('supplier').with('category').apply('retired').create()
    await ProductTranslationFactory.merge({
      productId: product.id,
      locale: 'fr',
      name: 'Stylo',
    }).create()
    await ProductTranslationFactory.merge({
      productId: product.id,
      locale: 'en',
      name: 'Pen',
    }).create()
    const variant = await ProductVariantFactory.merge({ productId: product.id }).create()
    await product.refresh()

    const index = await app.container.make(AdminProductIndexService)
    const result = await index.sync([product.id, product.id])

    assert.deepEqual(result, { indexed: 1, removed: 0 })
    assert.deepEqual(fake.admin.upserted, [
      [
        {
          id: product.id,
          slug: product.slug,
          reference: product.reference,
          supplierReference: product.supplierReference,
          names: ['Stylo', 'Pen'],
          skus: [variant.sku],
        },
      ],
    ])
  })

  test('sync retire un produit supprimé ; une liste vide ne fait rien', async ({ assert }) => {
    const product = await makeProduct()
    await product.delete()

    const index = await app.container.make(AdminProductIndexService)
    assert.deepEqual(await index.sync([product.id]), { indexed: 0, removed: 1 })
    assert.deepEqual(await index.sync([]), { indexed: 0, removed: 0 })
    assert.deepEqual(fake.admin.removed, [[product.id]])
    assert.lengthOf(fake.admin.upserted, 0)
  })

  test('reindexAll parcourt tous les produits par lots', async ({ assert }) => {
    searchConfig.batchSize = 2
    const products = await Promise.all([makeProduct(), makeProduct(), makeProduct()])
    await products[0].merge({ isActive: false }).save()

    const index = await app.container.make(AdminProductIndexService)
    const count = await index.reindexAll()

    assert.equal(count, 3)
    assert.deepEqual(
      fake.admin.replaced.map((batch) => batch.length),
      [2, 1]
    )
    assert.sameMembers(
      fake.admin.replaced.flat().map((document) => document.id),
      products.map((product) => product.id)
    )
  })

  test('un ProductChanged met aussi l’index admin à jour (IndexProductJob)', async ({ assert }) => {
    // Fiche sans organisation : hors de l'index public, mais dans l'index admin.
    const product = await makeProduct()

    await emitter.emit(ProductChanged, new ProductChanged(product.id))

    assert.deepEqual(fake.admin.indexedIds, [product.id])
    assert.deepEqual(fake.engine.removed, [[product.id]])
  })

  test('search:reindex-admin reconstruit l’index', async ({ assert }) => {
    const product = await makeProduct()

    const command = await ace.create(SearchReindexAdmin, [])
    await command.exec()

    assert.equal(command.exitCode, 0)
    assert.deepEqual(
      fake.admin.replaced.flat().map((document) => document.id),
      [product.id]
    )
  })
})

test.group('Recherche admin — sans MEILISEARCH_HOST (#340)', (group) => {
  useDatabase(group)
  const fake = useFakeEngines(group, false)

  test('aucun job, la commande prévient sans rien reconstruire', async ({ assert }) => {
    const product = await makeProduct()

    await emitter.emit(ProductChanged, new ProductChanged(product.id))
    const command = await ace.create(SearchReindexAdmin, [])
    await command.exec()

    assert.equal(command.exitCode, 0)
    assert.lengthOf(fake.admin.upserted, 0)
    assert.lengthOf(fake.admin.replaced, 0)
  })

  test('matchingIds renvoie null : la liste cherche dans PostgreSQL', async ({ assert }) => {
    const product = await makeProduct()

    const index = await app.container.make(AdminProductIndexService)
    assert.isNull(await index.matchingIds(product.slug))
    assert.lengthOf(fake.admin.queries, 0)
    assert.deepEqual(await listSlugs(product.slug), [product.slug])
  })
})

test.group('Recherche admin — liste des produits (#340)', (group) => {
  useDatabase(group)
  const fake = useFakeEngines(group)

  test('matchingIds interroge l’index avec le plafond de résultats', async ({ assert }) => {
    fake.admin.hits = [4, 2]

    const index = await app.container.make(AdminProductIndexService)

    assert.deepEqual(await index.matchingIds('stylo'), [4, 2])
    assert.deepEqual(fake.admin.queries, [{ query: 'stylo', limit: ADMIN_PRODUCT_SEARCH_MAX_HITS }])
  })

  test('les produits viennent des identifiants de l’index, pas des ILIKE', async ({ assert }) => {
    const matched = await makeProduct()
    const other = await makeProduct()
    fake.admin.hits = [matched.id]

    // Le terme ne figure dans aucun champ : seul l'index a pu trouver le produit.
    const slugs = await listSlugs('terme-introuvable-en-base')

    assert.deepEqual(slugs, [matched.slug])
    assert.notInclude(slugs, other.slug)
    assert.deepEqual(fake.admin.queries[0].query, 'terme-introuvable-en-base')
  })

  test('les filtres s’appliquent aux identifiants renvoyés par l’index', async ({ assert }) => {
    const published = await makeProduct()
    const unpublished = await makeProduct()
    await unpublished.merge({ isActive: false }).save()
    fake.admin.hits = [published.id, unpublished.id]

    assert.deepEqual(await listSlugs('stylo', { visibility: 'unpublished' }), [unpublished.slug])
  })

  test('le nom d’organisation est cherché dans PostgreSQL, en plus de l’index', async ({
    assert,
  }) => {
    const organization = await OrganizationFactory.apply('supplier')
      .merge({ name: 'Goodies Atlantique' })
      .create()
    const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
    const category = await CategoryFactory.create()
    const ofOrganization = await ProductFactory.merge({
      supplierId: supplier.id,
      categoryId: category.id,
    }).create()
    const fromIndex = await makeProduct()
    const unrelated = await makeProduct()
    fake.admin.hits = [fromIndex.id]

    const slugs = await listSlugs('atlantique')

    assert.sameMembers(slugs, [ofOrganization.slug, fromIndex.slug])
    assert.notInclude(slugs, unrelated.slug)
  })

  test('index injoignable ou absent : repli sur les ILIKE, mêmes résultats', async ({ assert }) => {
    const product = await makeProduct()
    await ProductTranslationFactory.merge({
      productId: product.id,
      locale: 'fr',
      name: 'Gourde isotherme spéciale',
    }).create()
    const variant = await ProductVariantFactory.merge({ productId: product.id }).create()
    await product.refresh()
    const other = await makeProduct()
    fake.admin.hits = new Error('index_not_found')

    const terms = [
      product.reference,
      product.supplierReference,
      'isotherme spé',
      variant.sku,
      product.slug,
    ]
    const results = await Promise.all(terms.map((term) => listSlugs(term)))

    results.forEach((slugs, position) => {
      assert.include(slugs, product.slug, terms[position])
      assert.notInclude(slugs, other.slug, terms[position])
    })
  })

  test('repli : les jokers de la saisie sont pris littéralement', async ({ assert }) => {
    await makeProduct()
    fake.admin.hits = new Error('unreachable')

    assert.deepEqual(await listSlugs('%'), [])
    assert.deepEqual(await listSlugs('_'), [])
  })

  test('la route de la liste passe par l’index', async ({ client, assert }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    const matched = await makeProduct()
    await makeProduct()
    fake.admin.hits = [matched.id]

    const response = await client
      .get('/fr/admin/products?search=stylo')
      .withInertia()
      .loginAs(admin)

    response.assertStatus(200)
    const slugs = response.inertiaProps.productList.data.map(
      (product: { slug: string }) => product.slug
    )
    assert.deepEqual(slugs, [matched.slug])
    assert.equal(response.inertiaProps.productList.meta.total, 1)
  })
})
