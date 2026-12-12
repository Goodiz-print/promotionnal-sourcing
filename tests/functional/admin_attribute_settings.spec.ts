import { test } from '@japa/runner'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import AdminAuditLog from '#models/admin_audit_log'
import Attribute from '#models/attribute'
import CategoryAttribute from '#models/category_attribute'
import type User from '#models/user'
import { createNamedAttribute, createValues, valueOrder } from '#tests/utils/attributes'
import { createMember } from '#tests/utils/organizations'
import { warmReferenceCache } from '#tests/utils/reference_data'
import { useDatabase } from '#tests/utils/setup'

/**
 * Réglages du back-office des filtres du catalogue (ADR 0009, incrément 7) :
 * liste multiple, mode ET / OU et axe de déclinaison d'un attribut, ordre de ses
 * valeurs, « affiché par défaut » d'un lien catégorie-attribut.
 */
const LIST_ONLY = 'Ce réglage est réservé aux attributs de type liste de valeurs'

const NON_LIST_TYPES = ['number', 'string', 'boolean'] as const

function platformAdmin(): Promise<User> {
  return UserFactory.apply('platformAdmin').create()
}

/** Propriétaire d'une organisation ordinaire : aucun droit plateforme. */
async function orgOwner(): Promise<User> {
  return createMember(await OrganizationFactory.create(), 'owner')
}

async function pivotOf(overrides: Partial<CategoryAttribute> = {}): Promise<CategoryAttribute> {
  const category = await CategoryFactory.create()
  const attribute = await AttributeFactory.create()
  return CategoryAttributeFactory.merge({
    categoryId: category.id,
    attributeId: attribute.id,
    isRequiredForPublication: false,
    isFilter: true,
    position: 1,
    ...overrides,
  }).create()
}

test.group('Admin — réglages de filtre d’un attribut', (group) => {
  useDatabase(group)

  test('mise à jour de liste multiple, mode ET et axe de déclinaison', async ({
    client,
    assert,
  }) => {
    const admin = await platformAdmin()
    const attribute = await createNamedAttribute('Tailles')
    const cache = await warmReferenceCache(['attributes'])

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ isMultiple: true, filterMode: 'all', isVariantAxis: true })

    response.assertStatus(302)
    response.assertHeader('location', '/fr/admin/attributes')
    await attribute.refresh()
    assert.isTrue(attribute.isMultiple)
    assert.equal(attribute.filterMode, 'all')
    assert.isTrue(attribute.isVariantAxis)
    assert.isFalse(cache.has('attributes'), 'cache des attributs invalidé')

    const audit = await AdminAuditLog.query()
      .where('action', 'attribute.updated')
      .where('targetId', attribute.id)
      .firstOrFail()
    assert.equal(audit.actorUserId, admin.id)
    assert.include(audit.changes?.after, { isMultiple: true, filterMode: 'all' })
  })

  test('l’écran d’édition relit les réglages enregistrés', async ({ client, assert }) => {
    const admin = await platformAdmin()
    const attribute = await createNamedAttribute('Tailles')

    await client
      .patch(`/fr/admin/attributes/${attribute.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ isMultiple: true, filterMode: 'all', isVariantAxis: true })
    const response = await client
      .get(`/fr/admin/attributes/${attribute.id}/edit`)
      .withInertia()
      .loginAs(admin)

    response.assertStatus(200)
    assert.include(response.inertiaProps!.attribute, {
      isMultiple: true,
      filterMode: 'all',
      isVariantAxis: true,
    })
  })

  test('un attribut du référentiel est modifiable et reste géré par le référentiel', async ({
    client,
    assert,
  }) => {
    const admin = await platformAdmin()
    const attribute = await createNamedAttribute('Matière', { managedBy: 'spec' })

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ isMultiple: true })

    response.assertStatus(302)
    await attribute.refresh()
    assert.isTrue(attribute.isMultiple)
    assert.equal(attribute.managedBy, 'spec')
  })

  NON_LIST_TYPES.forEach((type) => {
    test(`« liste multiple » est refusée sur un attribut ${type}, message traduit`, async ({
      client,
      assert,
    }) => {
      const admin = await platformAdmin()
      const attribute = await createNamedAttribute('Grammage', { type })

      const response = await client
        .patch(`/fr/admin/attributes/${attribute.id}`)
        .redirects(0)
        .withCsrfToken()
        .loginAs(admin)
        .json({ isMultiple: true, isVariantAxis: true })

      response.assertStatus(302)
      assert.deepEqual(response.flashMessages().inputErrorsBag, { isMultiple: [LIST_ONLY] })
      await attribute.refresh()
      assert.isFalse(attribute.isMultiple)
      // Saisie refusée en bloc : l'axe de déclinaison n'est pas écrit non plus.
      assert.isFalse(attribute.isVariantAxis)
    })
  })

  test('le mode ET est refusé sur un attribut numérique', async ({ client, assert }) => {
    const admin = await platformAdmin()
    const attribute = await createNamedAttribute('Grammage', { type: 'number' })

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ filterMode: 'all' })

    response.assertStatus(302)
    assert.deepEqual(response.flashMessages().inputErrorsBag, { filterMode: [LIST_ONLY] })
    await attribute.refresh()
    assert.equal(attribute.filterMode, 'any')
  })

  test('le message de refus suit la langue de l’interface', async ({ client, assert }) => {
    const admin = await platformAdmin()
    const attribute = await createNamedAttribute('Grammage', { type: 'number' })

    const response = await client
      .patch(`/en/admin/attributes/${attribute.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ isMultiple: true })

    assert.deepEqual(response.flashMessages().inputErrorsBag, {
      isMultiple: ['This setting only applies to attributes of type list of values'],
    })
  })

  test('les valeurs neutres et l’axe de déclinaison sont acceptés sur un attribut numérique', async ({
    client,
    assert,
  }) => {
    const admin = await platformAdmin()
    const attribute = await createNamedAttribute('Grammage', { type: 'number' })

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ isMultiple: false, filterMode: 'any', isVariantAxis: true })

    response.assertStatus(302)
    assert.notProperty(response.flashMessages(), 'inputErrorsBag')
    await attribute.refresh()
    assert.isTrue(attribute.isVariantAxis)
  })

  test('un mode de filtre inconnu est refusé', async ({ client, assert }) => {
    const admin = await platformAdmin()
    const attribute = await createNamedAttribute('Tailles')

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ filterMode: 'xor' })

    response.assertStatus(302)
    assert.property(response.flashMessages().inputErrorsBag, 'filterMode')
    await attribute.refresh()
    assert.equal(attribute.filterMode, 'any')
  })

  test('création d’une liste multiple en ET', async ({ client, assert }) => {
    const admin = await platformAdmin()

    const response = await client
      .post('/fr/admin/attributes')
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({
        slug: 'tailles-dispo',
        type: 'enum',
        isMultiple: true,
        filterMode: 'all',
        isVariantAxis: true,
        sourceLocale: 'fr',
        translations: { fr: { name: 'Tailles disponibles' } },
      })

    response.assertStatus(302)
    const created = await Attribute.findByOrFail('slug', 'tailles-dispo')
    assert.isTrue(created.isMultiple)
    assert.equal(created.filterMode, 'all')
    assert.isTrue(created.isVariantAxis)
  })

  test('création refusée : liste multiple en ET sur un nombre', async ({ client, assert }) => {
    const admin = await platformAdmin()

    const response = await client
      .post('/fr/admin/attributes')
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({
        slug: 'grammage-multiple',
        type: 'number',
        isMultiple: true,
        filterMode: 'all',
        sourceLocale: 'fr',
        translations: { fr: { name: 'Grammage' } },
      })

    response.assertStatus(302)
    assert.deepEqual(response.flashMessages().inputErrorsBag, {
      isMultiple: [LIST_ONLY],
      filterMode: [LIST_ONLY],
    })
    assert.isNull(await Attribute.findBy('slug', 'grammage-multiple'))
  })

  test('un propriétaire d’organisation ne peut pas modifier les réglages', async ({
    client,
    assert,
  }) => {
    const user = await orgOwner()
    const attribute = await createNamedAttribute('Tailles')

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(user)
      .json({ isMultiple: true, filterMode: 'all', isVariantAxis: true })

    // Écriture refusée : le 403 devient un flash d'erreur, sans effet en base.
    response.assertStatus(302)
    assert.property(response.flashMessages(), 'error')
    assert.notProperty(response.flashMessages(), 'success')
    await attribute.refresh()
    assert.isFalse(attribute.isMultiple)
    assert.equal(attribute.filterMode, 'any')
    assert.isFalse(attribute.isVariantAxis)
  })
})

test.group('Admin — ordre des valeurs d’un attribut', (group) => {
  useDatabase(group)

  test('descendre une valeur : ordre enregistré, audit, cache et écran d’édition', async ({
    client,
    assert,
  }) => {
    const admin = await platformAdmin()
    const attribute = await createNamedAttribute('Tailles')
    const [s] = await createValues(attribute, ['s', 'm', 'l'], (index) => index)
    const cache = await warmReferenceCache(['attributeValues'])

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}/values/${s.id}/move`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ direction: 'down' })

    response.assertStatus(302)
    assert.equal(response.flashMessages().success, 'Ordre des valeurs mis à jour.')
    assert.deepEqual(await valueOrder(attribute), ['m', 's', 'l'])
    assert.isFalse(cache.has('attributeValues'), 'cache des valeurs invalidé')
    const audit = await AdminAuditLog.query().where('action', 'attribute_value.reordered')
    assert.lengthOf(audit, 1)
    assert.equal(audit[0].targetId, s.id)
    assert.equal(audit[0].actorUserId, admin.id)

    const edit = await client
      .get(`/fr/admin/attributes/${attribute.id}/edit`)
      .withInertia()
      .loginAs(admin)
    assert.deepEqual(
      edit.inertiaProps!.attribute.values.map((value: { slug: string }) => value.slug),
      ['m', 's', 'l']
    )
  })

  test('monter la première valeur est sans effet : ni message, ni audit', async ({
    client,
    assert,
  }) => {
    const admin = await platformAdmin()
    const attribute = await createNamedAttribute('Tailles')
    const [s] = await createValues(attribute, ['s', 'm'], (index) => index)

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}/values/${s.id}/move`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ direction: 'up' })

    response.assertStatus(302)
    assert.notProperty(response.flashMessages(), 'success')
    assert.deepEqual(await valueOrder(attribute), ['s', 'm'])
    assert.lengthOf(await AdminAuditLog.query().where('action', 'attribute_value.reordered'), 0)
  })

  test('une direction invalide est refusée', async ({ client, assert }) => {
    const admin = await platformAdmin()
    const attribute = await createNamedAttribute('Tailles')
    const [s] = await createValues(attribute, ['s', 'm'], (index) => index)

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}/values/${s.id}/move`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ direction: 'sideways' })

    response.assertStatus(302)
    assert.property(response.flashMessages().inputErrorsBag, 'direction')
    assert.deepEqual(await valueOrder(attribute), ['s', 'm'])
  })

  test('une valeur d’un autre attribut est introuvable (404)', async ({ client, assert }) => {
    const admin = await platformAdmin()
    const attribute = await createNamedAttribute('Tailles')
    const other = await createNamedAttribute('Couleurs')
    const [x] = await createValues(other, ['x', 'y'], (index) => index)

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}/values/${x.id}/move`)
      .withCsrfToken()
      .loginAs(admin)
      .json({ direction: 'down' })

    response.assertStatus(404)
    assert.deepEqual(await valueOrder(other), ['x', 'y'])
  })

  test('un propriétaire d’organisation ne peut pas réordonner les valeurs', async ({
    client,
    assert,
  }) => {
    const user = await orgOwner()
    const attribute = await createNamedAttribute('Tailles')
    const [s] = await createValues(attribute, ['s', 'm'], (index) => index)

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}/values/${s.id}/move`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(user)
      .json({ direction: 'down' })

    // Écriture refusée : le 403 devient un flash d'erreur, sans effet en base.
    response.assertStatus(302)
    assert.property(response.flashMessages(), 'error')
    assert.notProperty(response.flashMessages(), 'success')
    assert.deepEqual(await valueOrder(attribute), ['s', 'm'])
  })

  test('un visiteur anonyme est renvoyé vers la connexion', async ({ client, assert }) => {
    const attribute = await createNamedAttribute('Tailles')
    const [s] = await createValues(attribute, ['s', 'm'], (index) => index)

    const response = await client
      .patch(`/fr/admin/attributes/${attribute.id}/values/${s.id}/move`)
      .redirects(0)
      .withCsrfToken()
      .json({ direction: 'down' })

    response.assertStatus(302)
    assert.match(String(response.header('location')), /^\/fr\/login/)
    assert.deepEqual(await valueOrder(attribute), ['s', 'm'])
  })
})

test.group('Admin — lien catégorie-attribut « affiché par défaut »', (group) => {
  useDatabase(group)

  test('décocher « affiché par défaut » : écrit, tracé et relu par l’écran d’édition', async ({
    client,
    assert,
  }) => {
    const admin = await platformAdmin()
    const pivot = await pivotOf()

    const response = await client
      .patch(`/fr/admin/categories/${pivot.categoryId}/attributes/${pivot.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ isDefaultVisible: false })

    response.assertStatus(302)
    assert.equal(response.flashMessages().success, 'Association mise à jour.')
    await pivot.refresh()
    assert.isFalse(pivot.isDefaultVisible)
    const audit = await AdminAuditLog.query()
      .where('action', 'category_attribute.updated')
      .where('targetId', pivot.id)
      .firstOrFail()
    assert.include(audit.changes?.before, { isDefaultVisible: true })
    assert.include(audit.changes?.after, { isDefaultVisible: false })

    const edit = await client
      .get(`/fr/admin/categories/${pivot.categoryId}/edit`)
      .withInertia()
      .loginAs(admin)
    const props = edit.inertiaProps as {
      categoryAttributes: { id: number; isDefaultVisible: boolean }[]
    }
    assert.isFalse(props.categoryAttributes.find((link) => link.id === pivot.id)!.isDefaultVisible)
  })

  test('un lien du référentiel est modifiable et reste géré par le référentiel', async ({
    client,
    assert,
  }) => {
    const admin = await platformAdmin()
    const pivot = await pivotOf({ managedBy: 'spec' })

    const response = await client
      .patch(`/fr/admin/categories/${pivot.categoryId}/attributes/${pivot.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ isDefaultVisible: false })

    response.assertStatus(302)
    await pivot.refresh()
    assert.isFalse(pivot.isDefaultVisible)
    assert.equal(pivot.managedBy, 'spec')
  })

  test('ajout d’un attribut rangé sous « plus de filtres »', async ({ client, assert }) => {
    const admin = await platformAdmin()
    const category = await CategoryFactory.create()
    const attribute = await AttributeFactory.create()

    const response = await client
      .post(`/fr/admin/categories/${category.id}/attributes`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ attributeId: attribute.id, isFilter: true, isDefaultVisible: false })

    response.assertStatus(302)
    const pivot = await CategoryAttribute.query()
      .where('categoryId', category.id)
      .where('attributeId', attribute.id)
      .firstOrFail()
    assert.isFalse(pivot.isDefaultVisible)
  })

  test('une valeur non booléenne est refusée', async ({ client, assert }) => {
    const admin = await platformAdmin()
    const pivot = await pivotOf()

    const response = await client
      .patch(`/fr/admin/categories/${pivot.categoryId}/attributes/${pivot.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(admin)
      .json({ isDefaultVisible: 'parfois' })

    response.assertStatus(302)
    assert.property(response.flashMessages().inputErrorsBag, 'isDefaultVisible')
    await pivot.refresh()
    assert.isTrue(pivot.isDefaultVisible)
  })

  test('un propriétaire d’organisation ne peut pas modifier le lien', async ({
    client,
    assert,
  }) => {
    const user = await orgOwner()
    const pivot = await pivotOf()

    const response = await client
      .patch(`/fr/admin/categories/${pivot.categoryId}/attributes/${pivot.id}`)
      .redirects(0)
      .withCsrfToken()
      .loginAs(user)
      .json({ isDefaultVisible: false })

    // Écriture refusée : le 403 devient un flash d'erreur, sans effet en base.
    response.assertStatus(302)
    assert.property(response.flashMessages(), 'error')
    assert.notProperty(response.flashMessages(), 'success')
    await pivot.refresh()
    assert.isTrue(pivot.isDefaultVisible)
  })
})
