import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { OrganizationFactory } from '#database/factories/organization_factory'
import OrganizationContextService from '#services/organization_context_service'
import { createMember, joinOrganization } from '#tests/utils/organizations'
import { useDatabase } from '#tests/utils/setup'

test.group('OrganizationContextService — otherOrganizationOf', (group) => {
  useDatabase(group, { seed: 'roles' })

  test("renvoie une autre organisation vivante dont l'utilisateur est membre", async ({
    assert,
  }) => {
    const current = await OrganizationFactory.create()
    const other = await OrganizationFactory.merge({ name: 'Autre Goodies' }).create()
    const user = await createMember(current, 'owner')
    await joinOrganization(user, other, 'member', { asCurrent: false })
    const service = await app.container.make(OrganizationContextService)

    assert.deepEqual(await service.otherOrganizationOf(user, other.id), {
      id: other.id,
      name: 'Autre Goodies',
    })
  })

  test('null pour la courante, une organisation étrangère ou archivée', async ({ assert }) => {
    const current = await OrganizationFactory.create()
    const foreign = await OrganizationFactory.create()
    const archived = await OrganizationFactory.apply('archived').create()
    const user = await createMember(current, 'owner')
    await joinOrganization(user, archived, 'owner', { asCurrent: false })
    const service = await app.container.make(OrganizationContextService)

    assert.isNull(await service.otherOrganizationOf(user, current.id))
    assert.isNull(await service.otherOrganizationOf(user, foreign.id))
    assert.isNull(await service.otherOrganizationOf(user, archived.id))
  })
})
