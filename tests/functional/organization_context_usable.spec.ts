import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { OrganizationFactory } from '#database/factories/organization_factory'
import OrganizationContextService from '#services/organization_context_service'
import { createMember, joinOrganization } from '#tests/utils/organizations'
import { membershipQueries, recordQueries } from '#tests/utils/queries'
import { useDatabase } from '#tests/utils/setup'

test.group('OrganizationContextService — ensureUsableOrganization', (group) => {
  useDatabase(group, { seed: 'roles' })

  test('organisation courante vivante : true, rien ne change', async ({ assert }) => {
    const organization = await OrganizationFactory.create()
    const user = await createMember(organization, 'owner')
    const service = await app.container.make(OrganizationContextService)

    assert.isTrue(await service.ensureUsableOrganization(user))
    await user.refresh()
    assert.equal(user.currentOrganizationId, organization.id)
  })

  test('courante archivée : bascule sur la plus ancienne adhésion vivante', async ({ assert }) => {
    const archived = await OrganizationFactory.apply('archived').create()
    const alive = await OrganizationFactory.create()
    const user = await createMember(alive, 'member')
    await joinOrganization(user, archived, 'owner')
    const service = await app.container.make(OrganizationContextService)

    assert.isTrue(await service.ensureUsableOrganization(user))
    await user.refresh()
    assert.equal(user.currentOrganizationId, alive.id)
  })

  test("plus aucune adhésion vivante : false, plus d'organisation courante", async ({ assert }) => {
    const archived = await OrganizationFactory.apply('archived').create()
    const user = await createMember(archived, 'owner')
    const service = await app.container.make(OrganizationContextService)

    assert.isFalse(await service.ensureUsableOrganization(user))
    await user.refresh()
    assert.isNull(user.currentOrganizationId)
  })

  test('adhésions fournies : ne les relit pas (#336)', async ({ assert }) => {
    const organization = await OrganizationFactory.create()
    const user = await createMember(organization, 'owner')
    const service = await app.container.make(OrganizationContextService)
    const memberships = await service.membershipsFor(user)

    const recorder = recordQueries()
    const usable = await service
      .ensureUsableOrganization(user, memberships)
      .finally(() => recorder.stop())

    assert.isTrue(usable)
    assert.lengthOf(membershipQueries(recorder.queries), 0)
  })

  test('adhésions fournies vides : bascule sans relire la base', async ({ assert }) => {
    const organization = await OrganizationFactory.create()
    const user = await createMember(organization, 'owner')
    const service = await app.container.make(OrganizationContextService)

    assert.isFalse(await service.ensureUsableOrganization(user, []))
    await user.refresh()
    assert.isNull(user.currentOrganizationId)
  })
})
