import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { CategoryFactory } from '#database/factories/category_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { SupplierProfileFactory } from '#database/factories/supplier_profile_factory'
import SupplierProfile from '#models/supplier_profile'
import ProductOriginService from '#services/product_origin_service'
import SearchSyncService from '#services/search_sync_service'
import SupplierProfileService from '#services/supplier_profile_service'
import { useDatabase } from '#tests/utils/setup'

/** Espion de `SearchSyncService` : organisations dont l'indexation est relancée. */
function searchSyncSpy() {
  const queued: number[] = []
  const spy = {
    queueOrganization: async (organizationId: number) => {
      queued.push(organizationId)
    },
  } as unknown as SearchSyncService
  return { spy, queued }
}

/** Organisation fournisseur avec une fiche sans origine propre. */
async function organizationWithUnknownOrigin() {
  const organization = await OrganizationFactory.apply('supplier').create()
  const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
  const category = await CategoryFactory.create()
  const product = await ProductFactory.merge({
    supplierId: supplier.id,
    categoryId: category.id,
  }).create()
  return { organization, product }
}

test.group('SupplierProfileService — provenance par défaut', (group) => {
  useDatabase(group)

  let queued: number[] = []
  group.each.setup(() => {
    const sync = searchSyncSpy()
    queued = sync.queued
    app.container.swap(SearchSyncService, () => sync.spy)
    return () => app.container.restore(SearchSyncService)
  })

  async function service() {
    return app.container.make(SupplierProfileService)
  }

  test('une nouvelle réponse recale la zone des fiches et relance l’indexation', async ({
    assert,
  }) => {
    const { organization, product } = await organizationWithUnknownOrigin()
    const profiles = await service()

    await profiles.upsertForOrganization(organization.id, { defaultOriginScope: 'europe' }, 'fr')

    await product.refresh()
    assert.equal(product.originZone, 'europe')
    assert.deepEqual(queued, [organization.id])
  })

  test('changer de réponse puis passer à « selon le produit »', async ({ assert }) => {
    const { organization, product } = await organizationWithUnknownOrigin()
    await SupplierProfileFactory.merge({
      organizationId: organization.id,
      defaultOriginScope: 'france',
    }).create()
    const profiles = await service()

    await profiles.upsertForOrganization(
      organization.id,
      { defaultOriginScope: 'outside_europe' },
      'fr'
    )
    await product.refresh()
    assert.equal(product.originZone, 'other')

    await profiles.upsertForOrganization(
      organization.id,
      { defaultOriginScope: 'per_product' },
      'fr'
    )
    await product.refresh()
    assert.isNull(product.originZone)
    assert.deepEqual(queued, [organization.id, organization.id])
  })

  test('réponse inchangée ou absente : ni recalcul ni indexation', async ({ assert }) => {
    const { organization } = await organizationWithUnknownOrigin()
    await SupplierProfileFactory.merge({
      organizationId: organization.id,
      defaultOriginScope: 'france',
    }).create()
    const profiles = await service()

    await profiles.upsertForOrganization(organization.id, { defaultOriginScope: 'france' }, 'fr')
    await profiles.upsertForOrganization(organization.id, { minOrderQuantity: 10 }, 'fr')

    assert.deepEqual(queued, [])
  })

  test('un échec du recalcul n’enregistre pas la réponse (même transaction)', async ({
    assert,
  }) => {
    const { organization } = await organizationWithUnknownOrigin()
    app.container.swap(ProductOriginService, () => {
      return {
        refreshOrganization: async () => {
          throw new Error('recalcul indisponible')
        },
      } as unknown as ProductOriginService
    })
    try {
      const profiles = await service()
      await assert.rejects(
        () =>
          profiles.upsertForOrganization(organization.id, { defaultOriginScope: 'europe' }, 'fr'),
        'recalcul indisponible'
      )
    } finally {
      app.container.restore(ProductOriginService)
    }

    const profile = await SupplierProfile.findBy('organizationId', organization.id)
    assert.isNull(profile)
    assert.deepEqual(queued, [])
  })
})
