import { test } from '@japa/runner'
import { landingRouteFor } from '#shared/helpers/landing'

test.group('landingRouteFor', () => {
  test('avec une organisation, atterrit sur le tableau de bord', ({ assert }) => {
    assert.equal(landingRouteFor({ hasOrganization: true, hasBackOffice: false }), 'dashboard.show')
    assert.equal(landingRouteFor({ hasOrganization: true, hasBackOffice: true }), 'dashboard.show')
  })

  test('sans organisation, un membre de l’équipe plateforme atterrit sur le back-office', ({
    assert,
  }) => {
    assert.equal(
      landingRouteFor({ hasOrganization: false, hasBackOffice: true }),
      'admin.dashboard'
    )
  })

  test('sans organisation ni rôle plateforme, atterrit sur l’onboarding', ({ assert }) => {
    assert.equal(
      landingRouteFor({ hasOrganization: false, hasBackOffice: false }),
      'onboarding.show'
    )
  })
})
