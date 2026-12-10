import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import ace from '@adonisjs/core/services/ace'
import emitter from '@adonisjs/core/services/emitter'
import db from '@adonisjs/lucid/services/db'
import ProductRefreshVisibility from '../../commands/product_refresh_visibility.js'
import ProductChanged from '#events/product_changed'
import Product from '#models/product'
import type Supplier from '#models/supplier'
import Organization from '#models/organization'
import type User from '#models/user'
import ModerationService from '#services/moderation_service'
import ProductVisibilityService from '#services/product_visibility_service'
import { CategoryFactory } from '#database/factories/category_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { UserFactory } from '#database/factories/user_factory'
import { useDatabase } from '#tests/utils/setup'
import type { ModerationDecision, ModerationTargetType } from '#shared/types/moderation'

/** Fiche fournisseur rattachée à une organisation fournisseur vivante. */
async function liveSupplier(): Promise<Supplier> {
  const organization = await OrganizationFactory.apply('supplier').create()
  return SupplierFactory.merge({ organizationId: organization.id }).create()
}

/** Produit de la fiche (actif par défaut). */
async function productOf(supplier: Supplier, isActive = true): Promise<Product> {
  const category = await CategoryFactory.create()
  return ProductFactory.merge({
    supplierId: supplier.id,
    categoryId: category.id,
    isActive,
  }).create()
}

/** Visibilité stockée, relue en base. */
async function storedVisibility(product: Product): Promise<boolean> {
  const fresh = await Product.findOrFail(product.id)
  return fresh.isPubliclyVisible
}

async function decide(
  target: { type: ModerationTargetType; id: number },
  status: ModerationDecision,
  reviewer: User
): Promise<void> {
  const moderation = await app.container.make(ModerationService)
  await moderation.decide({
    targetType: target.type,
    targetId: target.id,
    status,
    decidedBy: reviewer,
  })
}

/**
 * Visibilités stockées de plusieurs produits, dans leur ordre, en une requête :
 * la suite tourne dans une transaction globale (une seule connexion), des
 * lectures parallèles s'y disputeraient le client.
 */
async function storedVisibilities(products: Product[]): Promise<boolean[]> {
  const rows = await Product.query().whereIn(
    'id',
    products.map((product) => product.id)
  )
  const byId = new Map(rows.map((row) => [row.id, row.isPubliclyVisible]))
  return products.map((product) => byId.get(product.id) ?? false)
}

/** Rend la colonne volontairement fausse, comme une écriture passée hors des modèles. */
async function corrupt(products: Product[], visible: boolean): Promise<void> {
  await db
    .from('products')
    .whereIn(
      'id',
      products.map((product) => product.id)
    )
    .update({ is_publicly_visible: visible })
}

test.group('ProductVisibilityService — écriture du produit (#337)', (group) => {
  useDatabase(group)

  test('un produit actif d’une organisation vivante est visible dès sa création', async ({
    assert,
  }) => {
    const product = await productOf(await liveSupplier())
    assert.isTrue(await storedVisibility(product))
  })

  test('créé inactif, ou sur une fiche sans organisation (#240) : masqué', async ({ assert }) => {
    const inactive = await productOf(await liveSupplier(), false)
    const unlinked = await productOf(await SupplierFactory.create())

    assert.isFalse(await storedVisibility(inactive))
    assert.isFalse(await storedVisibility(unlinked))
  })

  test('is_active suit : dépublié puis republié', async ({ assert }) => {
    const product = await productOf(await liveSupplier())

    await product.merge({ isActive: false }).save()
    assert.isFalse(await storedVisibility(product))

    await product.merge({ isActive: true }).save()
    assert.isTrue(await storedVisibility(product))
  })

  test('changer de fiche fournisseur recalcule la visibilité', async ({ assert }) => {
    const product = await productOf(await liveSupplier())
    const unlinked = await SupplierFactory.create()

    await product.merge({ supplierId: unlinked.id }).save()
    assert.isFalse(await storedVisibility(product))
  })

  test('une écriture sans rapport ne recalcule pas la colonne', async ({ assert }) => {
    const product = await productOf(await liveSupplier())
    await corrupt([product], false)

    const fresh = await Product.findOrFail(product.id)
    await fresh.merge({ brand: 'Autre marque' }).save()
    assert.isFalse(await storedVisibility(product))
  })
})

test.group('ProductVisibilityService — modération (#337)', (group) => {
  useDatabase(group)

  test('rejet puis approbation du produit', async ({ assert }) => {
    const reviewer = await UserFactory.apply('platformAdmin').create()
    const product = await productOf(await liveSupplier())

    await decide({ type: 'product', id: product.id }, 'rejected', reviewer)
    assert.isFalse(await storedVisibility(product))

    await decide({ type: 'product', id: product.id }, 'approved', reviewer)
    assert.isTrue(await storedVisibility(product))
  })

  test('rejet puis approbation de l’organisation : tout son catalogue suit', async ({ assert }) => {
    const reviewer = await UserFactory.apply('platformAdmin').create()
    const supplier = await liveSupplier()
    const products = [await productOf(supplier), await productOf(supplier)]
    const other = await productOf(await liveSupplier())

    await decide({ type: 'organization', id: supplier.organizationId! }, 'rejected', reviewer)
    assert.deepEqual(await storedVisibilities(products), [false, false])
    assert.isTrue(await storedVisibility(other))

    await decide({ type: 'organization', id: supplier.organizationId! }, 'approved', reviewer)
    assert.deepEqual(await storedVisibilities(products), [true, true])
  })

  test('un produit rejeté reste masqué quand son organisation est approuvée', async ({
    assert,
  }) => {
    const reviewer = await UserFactory.apply('platformAdmin').create()
    const supplier = await liveSupplier()
    const product = await productOf(supplier)
    await decide({ type: 'product', id: product.id }, 'rejected', reviewer)

    await decide({ type: 'organization', id: supplier.organizationId! }, 'approved', reviewer)
    assert.isFalse(await storedVisibility(product))
  })

  test('décision annulée avec sa transaction : la colonne ne bouge pas', async ({ assert }) => {
    const reviewer = await UserFactory.apply('platformAdmin').create()
    const product = await productOf(await liveSupplier())
    const moderation = await app.container.make(ModerationService)

    const trx = await db.transaction()
    await moderation.decide(
      { targetType: 'product', targetId: product.id, status: 'rejected', decidedBy: reviewer },
      trx
    )
    await trx.rollback()

    assert.isTrue(await storedVisibility(product))
  })
})

test.group('ProductVisibilityService — organisation et fiche (#337)', (group) => {
  useDatabase(group)

  test('archivage puis restauration de l’organisation (#54)', async ({ assert }) => {
    const supplier = await liveSupplier()
    const product = await productOf(supplier)
    const organization = await Organization.findOrFail(supplier.organizationId)

    await organization.merge({ archivedAt: DateTime.now() }).save()
    assert.isFalse(await storedVisibility(product))

    await organization.merge({ archivedAt: null }).save()
    assert.isTrue(await storedVisibility(product))
  })

  test('renommer l’organisation ne recalcule pas ses produits', async ({ assert }) => {
    const supplier = await liveSupplier()
    const product = await productOf(supplier)
    await corrupt([product], false)
    const organization = await Organization.findOrFail(supplier.organizationId)

    await organization.merge({ name: 'Nouveau nom' }).save()
    assert.isFalse(await storedVisibility(product))
  })

  test('suppression de l’organisation : ses produits sont masqués (#240)', async ({ assert }) => {
    const supplier = await liveSupplier()
    const product = await productOf(supplier)
    const organization = await Organization.findOrFail(supplier.organizationId)

    await organization.delete()
    assert.isFalse(await storedVisibility(product))
  })

  test('rattachement puis détachement de la fiche fournisseur', async ({ assert }) => {
    const supplier = await SupplierFactory.create()
    const product = await productOf(supplier)
    const organization = await OrganizationFactory.apply('supplier').create()
    assert.isFalse(await storedVisibility(product))

    await supplier.merge({ organizationId: organization.id }).save()
    assert.isTrue(await storedVisibility(product))

    await supplier.merge({ organizationId: null }).save()
    assert.isFalse(await storedVisibility(product))
  })

  test('rattachée à une organisation archivée : reste masquée', async ({ assert }) => {
    const supplier = await SupplierFactory.create()
    const product = await productOf(supplier)
    const archived = await OrganizationFactory.apply('supplier').apply('archived').create()

    await supplier.merge({ organizationId: archived.id }).save()
    assert.isFalse(await storedVisibility(product))
  })
})

test.group('ProductVisibilityService — méthodes publiques (#337)', (group) => {
  useDatabase(group)
  group.each.teardown(() => emitter.restore())

  test('visibilityOf : fiche inconnue ou produit inactif → masqué', async ({ assert }) => {
    const visibility = await app.container.make(ProductVisibilityService)
    const supplier = await liveSupplier()

    assert.isFalse(await visibility.visibilityOf({ id: null, supplierId: 999999, isActive: true }))
    assert.isFalse(
      await visibility.visibilityOf({ id: null, supplierId: supplier.id, isActive: false })
    )
    assert.isTrue(
      await visibility.visibilityOf({ id: null, supplierId: supplier.id, isActive: true })
    )
  })

  test('refreshProducts : corrige les valeurs périmées et compte les changements', async ({
    assert,
  }) => {
    const visibility = await app.container.make(ProductVisibilityService)
    const product = await productOf(await liveSupplier())
    await corrupt([product], false)

    assert.equal(await visibility.refreshProducts([]), 0)
    assert.equal(await visibility.refreshProducts([product.id]), 1)
    assert.equal(await visibility.refreshProducts([product.id]), 0)
    assert.isTrue(await storedVisibility(product))
  })

  test('refreshSupplier et refreshOrganization ne touchent que leur périmètre', async ({
    assert,
  }) => {
    const visibility = await app.container.make(ProductVisibilityService)
    const supplier = await liveSupplier()
    const own = await productOf(supplier)
    const other = await productOf(await liveSupplier())
    await corrupt([own, other], false)

    assert.equal(await visibility.refreshSupplier(supplier.id), 1)
    assert.equal(await visibility.refreshOrganization(supplier.organizationId!), 0)
    assert.isTrue(await storedVisibility(own))
    assert.isFalse(await storedVisibility(other))
  })

  test('hideOrganization masque les produits de l’organisation', async ({ assert }) => {
    const visibility = await app.container.make(ProductVisibilityService)
    const supplier = await liveSupplier()
    const product = await productOf(supplier)

    await visibility.hideOrganization(supplier.organizationId!)
    assert.isFalse(await storedVisibility(product))
  })

  test('refreshAll : recalcul complet par lots, idempotent', async ({ assert }) => {
    const visibility = await app.container.make(ProductVisibilityService)
    const supplier = await liveSupplier()
    const shown = [await productOf(supplier), await productOf(supplier), await productOf(supplier)]
    const hidden = await productOf(await SupplierFactory.create())
    await corrupt(shown, false)
    await corrupt([hidden], true)
    const total = await Product.query().count('* as total').firstOrFail()
    const events = emitter.fake([ProductChanged])

    const first = await visibility.refreshAll(2)
    assert.deepEqual(first, { checked: Number(total.$extras.total), changed: 4 })
    assert.deepEqual(await storedVisibilities(shown), [true, true, true])
    assert.isFalse(await storedVisibility(hidden))
    // Les produits corrigés sont réindexés, et eux seuls.
    events.assertEmittedCount(ProductChanged, 4)
    events.assertEmitted(ProductChanged, ({ data }) => data.productId === hidden.id)

    const second = await visibility.refreshAll(2)
    assert.equal(second.changed, 0)
    events.assertEmittedCount(ProductChanged, 4)
  })
})

test.group('product:refresh-visibility (#337)', (group) => {
  useDatabase(group)

  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('recalcule tout le catalogue et rend la main en succès', async ({ assert }) => {
    const product = await productOf(await liveSupplier())
    await corrupt([product], false)

    const command = await ace.create(ProductRefreshVisibility, [])
    await command.exec()

    assert.equal(command.exitCode, 0)
    assert.isTrue(await storedVisibility(product))
    command.assertLogMatches(/1 corrigé/)
  })
})
