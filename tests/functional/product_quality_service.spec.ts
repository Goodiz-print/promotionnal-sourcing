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
import db from '@adonisjs/lucid/services/db'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import ProductAttribute from '#models/product_attribute'
import ProductQualityService from '#services/product_quality_service'
import {
  REQUIRED_CATEGORY_ATTRIBUTES_CTE,
  missingRequiredAttributeSlugsSql,
  requiredCategoryAttributesSql,
} from '#shared/helpers/product_quality'
import { PRODUCT_QUALITY_ALERT_FILTERS } from '#shared/types/product_quality'
import { useDatabase } from '#tests/utils/setup'
import type Product from '#models/product'
import type Supplier from '#models/supplier'

/** Ajoute une image, le nom + la description en fr et en et l'origine : fiche complète. */
async function complete(product: Product) {
  await product.merge({ originCountry: 'FR' }).save()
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
      missingRequiredAttribute: 0,
      missingOrigin: 0,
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
      missingRequiredAttribute: 0,
      // Seule `withVariant` (complétée) a une origine.
      missingOrigin: 2,
      total: 3,
    })
  })

  test('caractéristique obligatoire : catégorie et ancêtres, le lien le plus proche l’emporte', async ({
    assert,
  }) => {
    const { organization, supplier } = await supplierOrganization()
    const parent = await CategoryFactory.create()
    const child = await CategoryFactory.merge({ parentId: parent.id }).create()
    const [material, capacity, color] = await AttributeFactory.createMany(3)
    await CategoryAttributeFactory.merge([
      // Hérité du parent : obligatoire.
      { categoryId: parent.id, attributeId: material.id, isRequiredForPublication: true },
      // Obligatoire au parent, facultatif sur l'enfant : l'enfant l'emporte.
      { categoryId: parent.id, attributeId: color.id, isRequiredForPublication: true },
      { categoryId: child.id, attributeId: color.id, isRequiredForPublication: false },
      // Propre à l'enfant : obligatoire.
      { categoryId: child.id, attributeId: capacity.id, isRequiredForPublication: true },
    ]).createMany(4)

    const filled = await ProductFactory.merge({
      supplierId: supplier.id,
      categoryId: child.id,
    }).create()
    await complete(filled)
    await ProductAttribute.createMany([
      { productId: filled.id, attributeId: material.id, valueString: 'Coton', source: 'manual' },
      { productId: filled.id, attributeId: capacity.id, valueNumber: '33', source: 'feed' },
    ])
    const partial = await ProductFactory.merge({
      supplierId: supplier.id,
      categoryId: child.id,
    }).create()
    await complete(partial)
    await ProductAttribute.create({
      productId: partial.id,
      attributeId: material.id,
      valueString: 'Coton',
      source: 'manual',
    })

    const service = await app.container.make(ProductQualityService)
    const counts = await service.countsForOrganization(organization.id)
    assert.equal(counts.missingRequiredAttribute, 1)
    assert.equal(counts.total, 1)

    const [row] = await db
      .from('products as p')
      .withMaterialized(REQUIRED_CATEGORY_ATTRIBUTES_CTE, db.raw(requiredCategoryAttributesSql()))
      .where('p.id', partial.id)
      .select(db.raw(`${missingRequiredAttributeSlugsSql('p.id')} AS slugs`))
    assert.deepEqual(row.slugs, [capacity.slug])
  })

  test('origine : un pays ou une zone suffit', async ({ assert }) => {
    const { organization, supplier } = await supplierOrganization()
    const zoneOnly = await productOf(supplier)
    await complete(zoneOnly)
    await zoneOnly.merge({ originCountry: null, originZone: 'europe' }).save()
    const unknown = await productOf(supplier)
    await complete(unknown)
    await unknown.merge({ originCountry: null, originZone: null }).save()

    const service = await app.container.make(ProductQualityService)
    const counts = await service.countsForOrganization(organization.id)
    assert.equal(counts.missingOrigin, 1)
    assert.equal(counts.total, 1)
  })

  test('`families` : seules les familles demandées sont calculées et comptent dans le total', async ({
    assert,
  }) => {
    const { organization, supplier } = await supplierOrganization()
    const noOrigin = await productOf(supplier)
    await complete(noOrigin)
    await noOrigin.merge({ originCountry: null }).save()

    const service = await app.container.make(ProductQualityService)
    const counts = await service.countsForOrganization(
      organization.id,
      PRODUCT_QUALITY_ALERT_FILTERS
    )
    // L'origine n'est pas demandée : ni calculée (0) ni comptée.
    assert.equal(counts.missingOrigin, 0)
    assert.equal(counts.total, 0)
    const all = await service.countsForOrganization(organization.id)
    assert.equal(all.missingOrigin, 1)
    assert.equal(all.total, 1)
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
      missingRequiredAttribute: 0,
      missingOrigin: 2,
      total: 2,
    })
  })

  test('countsForPlatform : `families` restreint le total', async ({ assert }) => {
    const { supplier } = await supplierOrganization()
    const noOrigin = await productOf(supplier)
    await complete(noOrigin)
    await noOrigin.merge({ originCountry: null }).save()

    const service = await app.container.make(ProductQualityService)
    const all = await service.countsForPlatform()
    const alerted = await service.countsForPlatform(PRODUCT_QUALITY_ALERT_FILTERS)
    assert.equal(all.total, 1)
    assert.equal(alerted.total, 0)
  })

  test('countsByOrganization ne liste que les organisations concernées', async ({ assert }) => {
    const first = await supplierOrganization()
    await productOf(first.supplier)
    await productOf(first.supplier)
    const clean = await supplierOrganization()
    await complete(await productOf(clean.supplier))
    // Seule l'origine manque : comptée par défaut, pas pour la notification.
    const originOnly = await supplierOrganization()
    const noOrigin = await productOf(originOnly.supplier)
    await complete(noOrigin)
    await noOrigin.merge({ originCountry: null }).save()
    // Fiche importée sans organisation : pas de destinataire.
    await productOf(await SupplierFactory.create())

    const service = await app.container.make(ProductQualityService)
    const firstCounts = {
      organizationId: first.organization.id,
      missingImage: 2,
      missingTranslation: 2,
      missingRequiredAttribute: 0,
      missingOrigin: 2,
      total: 2,
    }
    assert.deepEqual(await service.countsByOrganization(), [
      firstCounts,
      {
        organizationId: originOnly.organization.id,
        missingImage: 0,
        missingTranslation: 0,
        missingRequiredAttribute: 0,
        missingOrigin: 1,
        total: 1,
      },
    ])
    // Familles de la notification : l'origine n'est ni calculée ni comptée.
    assert.deepEqual(await service.countsByOrganization(PRODUCT_QUALITY_ALERT_FILTERS), [
      { ...firstCounts, missingOrigin: 0 },
    ])
  })
})
