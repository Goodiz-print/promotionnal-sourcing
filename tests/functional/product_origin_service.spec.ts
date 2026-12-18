import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import searchConfig from '#config/search'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { SupplierProfileFactory } from '#database/factories/supplier_profile_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import type Product from '#models/product'
import ProductOriginService from '#services/product_origin_service'
import { useDatabase } from '#tests/utils/setup'
import type { DefaultOriginScope } from '#shared/types/organization'

/** Organisation fournisseur, sa fiche fournisseur et (au besoin) sa provenance par défaut. */
async function supplierWithScope(scope: DefaultOriginScope | null) {
  const organization = await OrganizationFactory.apply('supplier').create()
  await SupplierProfileFactory.merge({
    organizationId: organization.id,
    defaultOriginScope: scope,
  }).create()
  const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
  return { organization, supplier }
}

async function productOf(
  supplierId: number,
  origin: Partial<Pick<Product, 'originCountry' | 'madeInEurope' | 'originZone'>> = {}
) {
  const category = await CategoryFactory.create()
  return ProductFactory.merge({ supplierId, categoryId: category.id, ...origin }).create()
}

test.group('ProductOriginService — provenance par défaut du fournisseur', (group) => {
  useDatabase(group)

  async function service() {
    return app.container.make(ProductOriginService)
  }

  test('lit la provenance du profil de l’organisation rattachée', async ({ assert }) => {
    const { supplier } = await supplierWithScope('europe')
    const origin = await service()

    assert.equal(await origin.defaultScopeForSupplier(supplier.id), 'europe')
  })

  test('sans organisation, sans profil ou sans réponse : null', async ({ assert }) => {
    const unlinked = await SupplierFactory.create()
    const organization = await OrganizationFactory.apply('supplier').create()
    const withoutProfile = await SupplierFactory.merge({ organizationId: organization.id }).create()
    const { supplier: unanswered } = await supplierWithScope(null)
    const origin = await service()

    assert.isNull(await origin.defaultScopeForSupplier(unlinked.id))
    assert.isNull(await origin.defaultScopeForSupplier(withoutProfile.id))
    assert.isNull(await origin.defaultScopeForSupplier(unanswered.id))
  })

  test('plusieurs fournisseurs en une table, seuls ceux qui ont répondu', async ({ assert }) => {
    const { supplier: french } = await supplierWithScope('france')
    const { supplier: abroad } = await supplierWithScope('outside_europe')
    const { supplier: unanswered } = await supplierWithScope(null)
    const origin = await service()

    const scopes = await origin.defaultScopesForSuppliers([french.id, abroad.id, unanswered.id])

    assert.equal(scopes.size, 2)
    assert.equal(scopes.get(french.id), 'france')
    assert.equal(scopes.get(abroad.id), 'outside_europe')
    assert.isFalse(scopes.has(unanswered.id))
    const none = await origin.defaultScopesForSuppliers([])
    assert.equal(none.size, 0)
  })

  test('recale la zone des fiches sans origine, garde l’origine propre', async ({ assert }) => {
    const { organization, supplier } = await supplierWithScope('france')
    const unknown = await productOf(supplier.id)
    const chinese = await productOf(supplier.id, { originCountry: 'CN', originZone: 'other' })
    const stranger = await SupplierFactory.create()
    const elsewhere = await productOf(stranger.id)
    const origin = await service()

    assert.equal(await origin.refreshOrganization(organization.id), 1)

    await unknown.refresh()
    await chinese.refresh()
    await elsewhere.refresh()
    assert.equal(unknown.originZone, 'france')
    assert.equal(chinese.originZone, 'other')
    // Fiche d'un autre fournisseur : intouchée.
    assert.isNull(elsewhere.originZone)
    // Idempotent : rien de plus à écrire.
    assert.equal(await origin.refreshOrganization(organization.id), 0)
  })

  test('« selon le produit » retire la zone de repli', async ({ assert }) => {
    const { organization, supplier } = await supplierWithScope('per_product')
    const product = await productOf(supplier.id, { originZone: 'europe' })
    const origin = await service()

    assert.equal(await origin.refreshOrganization(organization.id), 1)

    await product.refresh()
    assert.isNull(product.originZone)
  })

  test('recale par lots au-delà de la taille d’un lot', async ({ assert }) => {
    const { organization, supplier } = await supplierWithScope('europe')
    const category = await CategoryFactory.create()
    const previousSize = searchConfig.batchSize
    searchConfig.batchSize = 2
    try {
      await ProductFactory.merge({ supplierId: supplier.id, categoryId: category.id }).createMany(5)
      const origin = await service()

      assert.equal(await origin.refreshOrganization(organization.id), 5)
    } finally {
      searchConfig.batchSize = previousSize
    }

    const zones = await db.from('products').where('supplier_id', supplier.id).select('origin_zone')
    assert.deepEqual(
      zones.map((row) => row.origin_zone),
      ['europe', 'europe', 'europe', 'europe', 'europe']
    )
  })

  test('une fiche fournisseur suit la provenance de son organisation actuelle', async ({
    assert,
  }) => {
    const { supplier } = await supplierWithScope('outside_europe')
    const product = await productOf(supplier.id, { originZone: 'france' })
    const origin = await service()

    assert.equal(await origin.refreshSupplier(supplier.id), 1)
    await product.refresh()
    assert.equal(product.originZone, 'other')

    // Détachée : plus de provenance, la zone de repli disparaît.
    await supplier.merge({ organizationId: null }).save()
    assert.equal(await origin.refreshSupplier(supplier.id), 1)
    await product.refresh()
    assert.isNull(product.originZone)
  })
})
