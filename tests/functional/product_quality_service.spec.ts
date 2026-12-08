import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { CategoryFactory } from '#database/factories/category_factory'
import { ModerationDecisionFactory } from '#database/factories/moderation_decision_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { ProductImageFactory } from '#database/factories/product_image_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import { ProductVariantFactory } from '#database/factories/product_variant_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import ProductQualityService from '#services/product_quality_service'
import { useDatabase } from '#tests/utils/setup'
import type Product from '#models/product'
import type Supplier from '#models/supplier'

/** Ajoute une image et le nom + la description en fr et en : fiche complète. */
async function complete(product: Product) {
  await ProductImageFactory.merge({ productId: product.id }).create()
  await ProductTranslationFactory.merge([
    { productId: product.id, locale: 'fr', description: 'Description' },
    { productId: product.id, locale: 'en', description: 'Description' },
  ]).createMany(2)
}

async function productOf(supplier: Supplier, state?: 'unpublished' | 'retired') {
  const category = await CategoryFactory.create()
  const factory = ProductFactory.merge({ supplierId: supplier.id, categoryId: category.id })
  return state ? factory.apply(state).create() : factory.create()
}

async function supplierOrganization() {
  const organization = await OrganizationFactory.apply('supplier').create()
  const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
  return { organization, supplier }
}

test.group('ProductQualityService — countsForOrganization', (group) => {
  useDatabase(group, { seed: 'none' })

  test('fiche complète : aucun manque', async ({ assert }) => {
    const { organization, supplier } = await supplierOrganization()
    await complete(await productOf(supplier))
    const service = await app.container.make(ProductQualityService)

    assert.deepEqual(await service.countsForOrganization(organization.id), {
      missingImage: 0,
      missingTranslation: 0,
      total: 0,
    })
  })

  test('compte galerie vide, variante sans image et traduction incomplète', async ({ assert }) => {
    const { organization, supplier } = await supplierOrganization()

    // Aucune image ni traduction : compte dans les deux familles, une fois au total.
    await productOf(supplier)
    // Variante active sans image.
    const withVariant = await productOf(supplier)
    await complete(withVariant)
    await ProductVariantFactory.merge({ productId: withVariant.id, imageId: null }).create()
    // Description anglaise vide.
    const noEnglish = await productOf(supplier)
    await ProductImageFactory.merge({ productId: noEnglish.id }).create()
    await ProductTranslationFactory.merge([
      { productId: noEnglish.id, locale: 'fr', description: 'Description' },
      { productId: noEnglish.id, locale: 'en', description: '  ' },
    ]).createMany(2)

    const service = await app.container.make(ProductQualityService)
    assert.deepEqual(await service.countsForOrganization(organization.id), {
      missingImage: 2,
      missingTranslation: 2,
      total: 3,
    })
  })

  test('ignore brouillons, archivés, rejetés et les autres organisations', async ({ assert }) => {
    const { organization, supplier } = await supplierOrganization()
    await productOf(supplier, 'unpublished')
    await productOf(supplier, 'retired')
    const rejected = await productOf(supplier)
    await ModerationDecisionFactory.apply('rejected').merge({ targetId: rejected.id }).create()
    const other = await supplierOrganization()
    await productOf(other.supplier)

    const service = await app.container.make(ProductQualityService)
    const counts = await service.countsForOrganization(organization.id)
    assert.equal(counts.total, 0)
  })

  test('une variante inactive sans image ne compte pas', async ({ assert }) => {
    const { organization, supplier } = await supplierOrganization()
    const product = await productOf(supplier)
    await complete(product)
    await ProductVariantFactory.merge({ productId: product.id, isActive: false }).create()

    const service = await app.container.make(ProductQualityService)
    const counts = await service.countsForOrganization(organization.id)
    assert.equal(counts.missingImage, 0)
  })
})

test.group('ProductQualityService — plateforme et organisations', (group) => {
  useDatabase(group, { seed: 'none' })

  test('countsForPlatform compte tous les produits publiés, même sans organisation', async ({
    assert,
  }) => {
    const { supplier } = await supplierOrganization()
    await productOf(supplier)
    const orphan = await SupplierFactory.create()
    await productOf(orphan)
    await complete(await productOf(orphan))

    const service = await app.container.make(ProductQualityService)
    assert.deepEqual(await service.countsForPlatform(), {
      missingImage: 2,
      missingTranslation: 2,
      total: 2,
    })
  })

  test('countsByOrganization ne liste que les organisations concernées', async ({ assert }) => {
    const first = await supplierOrganization()
    await productOf(first.supplier)
    await productOf(first.supplier)
    const clean = await supplierOrganization()
    await complete(await productOf(clean.supplier))
    // Fiche importée sans organisation : pas de destinataire.
    await productOf(await SupplierFactory.create())

    const service = await app.container.make(ProductQualityService)
    assert.deepEqual(await service.countsByOrganization(), [
      { organizationId: first.organization.id, missingImage: 2, missingTranslation: 2, total: 2 },
    ])
  })
})
