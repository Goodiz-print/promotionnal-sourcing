import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { UserFactory } from '#database/factories/user_factory'
import UserDashboardPreference from '#models/user_dashboard_preference'
import type User from '#models/user'
import { createMember } from '#tests/utils/organizations'
import { useDatabase } from '#tests/utils/setup'
import type { DashboardKind } from '#shared/types/dashboard'

/**
 * Envoi du panneau « Personnaliser ». Les cas d'échec de validation ajoutent
 * `.withInertia()` : une visite Inertia est renvoyée vers la page (303).
 */
function put(client: ApiClient, url: string, body: unknown) {
  return client.put(url).redirects(0).withCsrfToken().json(body)
}

async function savedWidgets(user: User, kind: DashboardKind) {
  const preference = await UserDashboardPreference.query()
    .select('widgets')
    .where('userId', user.id)
    .where('dashboard', kind)
    .first()
  return preference?.widgets ?? null
}

test.group('Widgets — tableau de bord d’organisation', (group) => {
  useDatabase(group, { seed: 'roles' })

  test('enregistre l’ordre et la visibilité, puis revient à la page', async ({
    client,
    assert,
  }) => {
    const owner = await createMember(await OrganizationFactory.apply('both').create(), 'owner')
    const widgets = [
      { key: 'supplierSummary', visible: true },
      { key: 'buyerSummary', visible: false },
    ]

    const response = await put(client, '/fr/dashboard/widgets', { widgets })
      .header('referer', '/fr/dashboard')
      .loginAs(owner)

    response.assertStatus(302)
    response.assertHeader('location', '/fr/dashboard')
    assert.deepEqual(await savedWidgets(owner, 'organization'), widgets)
  })

  test('remplace une disposition existante sans en créer une seconde', async ({
    client,
    assert,
  }) => {
    const owner = await createMember(await OrganizationFactory.create(), 'owner')

    await put(client, '/fr/dashboard/widgets', {
      widgets: [{ key: 'buyerSummary', visible: false }],
    }).loginAs(owner)
    await put(client, '/fr/dashboard/widgets', {
      widgets: [{ key: 'buyerSummary', visible: true }],
    }).loginAs(owner)

    const rows = await UserDashboardPreference.query().select('id').where('userId', owner.id)
    assert.lengthOf(rows, 1)
    assert.deepEqual(await savedWidgets(owner, 'organization'), [
      { key: 'buyerSummary', visible: true },
    ])
  })

  test('refuse un visiteur anonyme et un utilisateur sans organisation', async ({
    client,
    assert,
  }) => {
    const body = { widgets: [{ key: 'buyerSummary', visible: true }] }
    const anonymous = await put(client, '/fr/dashboard/widgets', body)
    assert.isAtLeast(anonymous.status(), 300)

    const loner = await UserFactory.create()
    const response = await put(client, '/fr/dashboard/widgets', body).loginAs(loner)
    response.assertHeader('location', '/fr/onboarding')
    assert.isNull(await savedWidgets(loner, 'organization'))
    const rows = await UserDashboardPreference.query().select('id')
    assert.lengthOf(rows, 0)
  })

  test('refuse une clé d’un autre tableau de bord, une clé répétée ou un booléen manquant', async ({
    client,
    assert,
  }) => {
    const owner = await createMember(await OrganizationFactory.create(), 'owner')
    const invalid = [
      [{ key: 'kpis', visible: true }],
      [
        { key: 'buyerSummary', visible: true },
        { key: 'buyerSummary', visible: false },
      ],
      [{ key: 'buyerSummary' }],
    ]

    const responses = await Promise.all(
      invalid.map((widgets) =>
        put(client, '/fr/dashboard/widgets', { widgets }).withInertia().loginAs(owner)
      )
    )
    responses.forEach((response) => response.assertStatus(303))
    assert.isNull(await savedWidgets(owner, 'organization'))
  })
})

test.group('Widgets — accueil du back-office', (group) => {
  useDatabase(group, { seed: 'roles' })

  test('un membre de l’équipe affiche les KPI et les place en tête', async ({ client, assert }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    const widgets = [
      { key: 'kpis', visible: true },
      { key: 'counters', visible: true },
      { key: 'platformHealth', visible: false },
      { key: 'queueHealth', visible: true },
    ]

    const response = await put(client, '/fr/admin/widgets', { widgets }).loginAs(admin)

    response.assertStatus(302)
    assert.deepEqual(await savedWidgets(admin, 'admin'), widgets)

    // Blocs lourds différés (#348) : demandés par rechargement partiel.
    const page = await client
      .get('/fr/admin')
      .withInertiaPartialReload('admin/dashboard', ['widgets', 'kpis', 'platform'] as never[])
      .loginAs(admin)
    assert.deepEqual(page.inertiaProps.widgets, widgets)
    assert.isNotNull(page.inertiaProps.kpis)
    assert.isNull(page.inertiaProps.platform)
  })

  test('la disposition du back-office est distincte de celle de l’organisation', async ({
    client,
    assert,
  }) => {
    const admin = await UserFactory.apply('platformAdmin').create()

    await put(client, '/fr/admin/widgets', { widgets: [{ key: 'kpis', visible: true }] }).loginAs(
      admin
    )

    assert.isNull(await savedWidgets(admin, 'organization'))
  })

  test('refuse un utilisateur sans rôle plateforme', async ({ client, assert }) => {
    const owner = await createMember(await OrganizationFactory.create(), 'owner')

    const response = await put(client, '/fr/admin/widgets', {
      widgets: [{ key: 'kpis', visible: true }],
    })
      .header('Accept', 'application/json')
      .loginAs(owner)

    response.assertStatus(403)
    assert.isNull(await savedWidgets(owner, 'admin'))
  })

  test('refuse une clé du tableau de bord d’organisation', async ({ client, assert }) => {
    const admin = await UserFactory.apply('platformAdmin').create()

    const response = await put(client, '/fr/admin/widgets', {
      widgets: [{ key: 'buyerSummary', visible: true }],
    })
      .withInertia()
      .loginAs(admin)

    response.assertStatus(303)
    assert.isNull(await savedWidgets(admin, 'admin'))
  })
})
