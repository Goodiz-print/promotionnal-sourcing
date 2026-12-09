import { test } from '@japa/runner'
import { isNavigationTarget, isPageNavigation, pathOf } from '#shared/helpers/navigation_loading'
import type { NavigationVisit } from '#shared/types/navigation'

function visit(overrides: Partial<NavigationVisit> = {}): NavigationVisit {
  return {
    method: 'get',
    only: [],
    except: [],
    async: false,
    prefetch: false,
    showProgress: true,
    ...overrides,
  }
}

test.group('isPageNavigation', () => {
  test('retient un GET complet, synchrone et non préchargé', ({ assert }) => {
    assert.isTrue(isPageNavigation(visit()))
    assert.isTrue(isPageNavigation(visit({ method: 'GET' })))
  })

  test('ignore les rechargements partiels', ({ assert }) => {
    assert.isFalse(isPageNavigation(visit({ only: ['products'] })))
    assert.isFalse(isPageNavigation(visit({ except: ['categories'] })))
  })

  test('ignore les envois de formulaire', ({ assert }) => {
    assert.isFalse(isPageNavigation(visit({ method: 'post' })))
    assert.isFalse(isPageNavigation(visit({ method: 'patch' })))
    assert.isFalse(isPageNavigation(visit({ method: 'delete' })))
  })

  test('ignore les visites en arrière-plan ou sans progression', ({ assert }) => {
    assert.isFalse(isPageNavigation(visit({ async: true })))
    assert.isFalse(isPageNavigation(visit({ prefetch: true })))
    assert.isFalse(isPageNavigation(visit({ showProgress: false })))
  })
})

test.group('pathOf', () => {
  test('retire la query string et l’ancre', ({ assert }) => {
    assert.equal(pathOf('/fr/rfqs?page=2'), '/fr/rfqs')
    assert.equal(pathOf('/fr/rfqs#top'), '/fr/rfqs')
    assert.equal(pathOf('/fr/rfqs'), '/fr/rfqs')
  })
})

test.group('isNavigationTarget', () => {
  test('correspond au même chemin, query string comprise', ({ assert }) => {
    assert.isTrue(isNavigationTarget('/fr/rfqs', '/fr/rfqs'))
    assert.isTrue(isNavigationTarget('/fr/rfqs?page=2', '/fr/rfqs'))
    assert.isTrue(isNavigationTarget('/fr/admin/products', '/fr/admin/products?status=draft'))
  })

  test('ne correspond ni à une page enfant, ni à un autre chemin, ni sans navigation', ({
    assert,
  }) => {
    assert.isFalse(isNavigationTarget('/fr/rfqs/12', '/fr/rfqs'))
    assert.isFalse(isNavigationTarget('/fr/orders', '/fr/rfqs'))
    assert.isFalse(isNavigationTarget(null, '/fr/rfqs'))
  })
})
