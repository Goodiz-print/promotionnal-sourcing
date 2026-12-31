import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { NotificationFactory } from '#database/factories/notification_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { ProductImageFactory } from '#database/factories/product_image_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { UserFactory } from '#database/factories/user_factory'
import NotifyProductQualityJob from '#jobs/notify_product_quality_job'
import Notification from '#models/notification'
import ProductQualityAlertService from '#services/product_quality_alert_service'
import NotificationService from '#services/notification_service'
import app from '@adonisjs/core/services/app'
import { createMember, joinOrganization } from '#tests/utils/organizations'
import { useDatabase } from '#tests/utils/setup'
import type Organization from '#models/organization'

/** Fournisseur avec un produit publié sans image ni traduction. */
async function incompleteSupplier(organization: Organization) {
  const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
  await ProductFactory.merge({ supplierId: supplier.id }).with('category').create()
}

test.group('ProductQualityAlertService — notifyAll', (group) => {
  useDatabase(group, { seed: 'roles' })
  group.each.teardown(() => app.container.restore(NotificationService))

  test('notifie owners et admins du fournisseur, pas les membres', async ({ assert }) => {
    const organization = await OrganizationFactory.apply('supplier').create()
    const owner = await createMember(organization, 'owner')
    const admin = await createMember(organization, 'admin')
    const member = await createMember(organization, 'member')
    await incompleteSupplier(organization)

    const service = await app.container.make(ProductQualityAlertService)
    const result = await service.notifyAll()

    assert.deepEqual(result, { organizations: 1, members: 2, admins: 0 })
    const notified = await Notification.query().where('type', 'product.quality_missing')
    assert.sameMembers(
      notified.map((row) => row.userId),
      [owner.id, admin.id]
    )
    assert.notInclude(
      notified.map((row) => row.userId),
      member.id
    )
    assert.deepEqual(notified[0].data, {
      missingImage: 1,
      missingTranslation: 1,
      total: 1,
      organizationId: organization.id,
      organizationName: organization.name,
    })
  })

  test('notifie les administrateurs plateforme avec les totaux', async ({ assert }) => {
    const platformAdmin = await UserFactory.apply('platformAdmin').create()
    await incompleteSupplier(await OrganizationFactory.apply('supplier').create())

    const service = await app.container.make(ProductQualityAlertService)
    const result = await service.notifyAll()

    assert.equal(result.admins, 1)
    const alert = await Notification.query()
      .where('userId', platformAdmin.id)
      .where('type', 'product.platform_quality_missing')
      .firstOrFail()
    assert.deepEqual(alert.data, { missingImage: 1, missingTranslation: 1, total: 1 })
  })

  test("n'empile pas une alerte encore non lue, mais renotifie après lecture", async ({
    assert,
  }) => {
    const organization = await OrganizationFactory.apply('supplier').create()
    const owner = await createMember(organization, 'owner')
    await incompleteSupplier(organization)
    await NotificationFactory.merge({
      userId: owner.id,
      type: 'product.quality_missing',
      data: { organizationId: organization.id },
    }).create()

    const service = await app.container.make(ProductQualityAlertService)
    const first = await service.notifyAll()
    assert.equal(first.members, 0)

    await Notification.query().where('userId', owner.id).update({ readAt: DateTime.now() })
    const second = await service.notifyAll()
    assert.equal(second.members, 1)
  })

  test('un owner de deux fournisseurs reçoit une alerte par organisation, sans blocage croisé', async ({
    assert,
  }) => {
    const first = await OrganizationFactory.apply('supplier').create()
    const second = await OrganizationFactory.apply('supplier').create()
    const owner = await createMember(first, 'owner')
    await joinOrganization(owner, second, 'owner', { asCurrent: false })
    await incompleteSupplier(first)
    await incompleteSupplier(second)
    // Alerte non lue de la première organisation : elle ne masque pas la seconde.
    await NotificationFactory.merge({
      userId: owner.id,
      type: 'product.quality_missing',
      data: { organizationId: first.id },
    }).create()

    const service = await app.container.make(ProductQualityAlertService)
    const result = await service.notifyAll()

    assert.equal(result.members, 1)
    const alerts = await Notification.query()
      .where('userId', owner.id)
      .where('type', 'product.quality_missing')
      .whereNull('readAt')
    assert.sameMembers(
      alerts.map((alert) => alert.data.organizationId),
      [first.id, second.id]
    )
  })

  test("une alerte plateforme non lue n'est pas redoublée", async ({ assert }) => {
    const platformAdmin = await UserFactory.apply('platformAdmin').create()
    await incompleteSupplier(await OrganizationFactory.apply('supplier').create())
    await NotificationFactory.merge({
      userId: platformAdmin.id,
      type: 'product.platform_quality_missing',
    }).create()

    const service = await app.container.make(ProductQualityAlertService)
    const result = await service.notifyAll()

    assert.equal(result.admins, 0)
  })

  test('ignore organisations archivées et catalogue complet', async ({ assert }) => {
    const archived = await OrganizationFactory.apply('supplier').apply('archived').create()
    await createMember(archived, 'owner')
    await incompleteSupplier(archived)
    await UserFactory.apply('platformAdmin').create()

    const notified: number[] = []
    app.container.swap(NotificationService, () => {
      return {
        notify: async (user: { id: number }) => {
          notified.push(user.id)
        },
      } as unknown as NotificationService
    })
    const service = await app.container.make(ProductQualityAlertService)
    const result = await service.notifyAll()

    // L'organisation archivée n'est pas prévenue ; l'équipe plateforme l'est (produit publié).
    assert.equal(result.organizations, 0)
    assert.equal(result.admins, 1)
    assert.lengthOf(notified, 1)
  })

  test('aucun produit incomplet : aucune notification', async ({ assert }) => {
    await UserFactory.apply('platformAdmin').create()
    const service = await app.container.make(ProductQualityAlertService)

    assert.deepEqual(await service.notifyAll(), { organizations: 0, members: 0, admins: 0 })
  })

  test('origine ou caractéristique manquante seule : aucune notification', async ({ assert }) => {
    const organization = await OrganizationFactory.apply('supplier').create()
    await createMember(organization, 'owner')
    await UserFactory.apply('platformAdmin').create()
    const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
    // Image et texte fr/en présents, mais ni pays ni zone d'origine.
    const product = await ProductFactory.merge({ supplierId: supplier.id, originCountry: null })
      .with('category')
      .create()
    await ProductImageFactory.merge({ productId: product.id }).create()
    await ProductTranslationFactory.merge([
      { productId: product.id, locale: 'fr', description: 'Description' },
      { productId: product.id, locale: 'en', description: 'Description' },
    ]).createMany(2)

    const service = await app.container.make(ProductQualityAlertService)

    assert.deepEqual(await service.notifyAll(), { organizations: 0, members: 0, admins: 0 })
    const notifications = await Notification.query().count('* as total').firstOrFail()
    assert.equal(Number(notifications.$extras.total), 0)
  })

  test('le job lance la passe d’alertes', async ({ assert }) => {
    const organization = await OrganizationFactory.apply('supplier').create()
    await createMember(organization, 'owner')
    await incompleteSupplier(organization)

    await new NotifyProductQualityJob().execute()

    const alerts = await Notification.query().where('type', 'product.quality_missing')
    assert.lengthOf(alerts, 1)
  })
})
