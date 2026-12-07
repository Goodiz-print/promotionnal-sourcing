import { test } from '@japa/runner'
import { Bouncer } from '@adonisjs/bouncer'
import * as abilities from '#abilities/main'
import { UserFactory } from '#database/factories/user_factory'
import type User from '#models/user'
import { ADMIN_DASHBOARD_WIDGETS } from '#shared/types/dashboard'

/** Widgets du back-office que l'ability ouvre à `user` (sans base : `make`). */
async function visibleTo(user: User) {
  const bouncer = new Bouncer(user, abilities)
  const allowed = await Promise.all(
    ADMIN_DASHBOARD_WIDGETS.map((widget) => bouncer.allows('canViewAdminDashboardWidget', widget))
  )
  return ADMIN_DASHBOARD_WIDGETS.filter((_, index) => allowed[index])
}

test.group('Ability — canViewAdminDashboardWidget', () => {
  test('admin : tous les widgets', async ({ assert }) => {
    const user = await UserFactory.apply('platformAdmin').make()
    assert.deepEqual(await visibleTo(user), [...ADMIN_DASHBOARD_WIDGETS])
  })

  test('analyste : compteurs et KPI ; modérateur : compteurs seuls', async ({ assert }) => {
    const analyst = await UserFactory.apply('platformAnalyst').make()
    const moderator = await UserFactory.apply('platformModerator').make()

    assert.deepEqual(await visibleTo(analyst), ['counters', 'kpis'])
    assert.deepEqual(await visibleTo(moderator), ['counters'])
  })

  test('sans rôle plateforme : aucun widget', async ({ assert }) => {
    const user = await UserFactory.make()
    assert.deepEqual(await visibleTo(user), [])
  })
})
