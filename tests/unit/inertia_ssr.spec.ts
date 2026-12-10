import { existsSync } from 'node:fs'
import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { SSR_PAGE_PREFIXES, shouldRenderOnServer } from '#shared/helpers/inertia_ssr'

test.group('shouldRenderOnServer', () => {
  test('pré-rend les pages publiques', ({ assert }) => {
    const publicPages = [
      'marketing/home',
      'products/index',
      'products/show',
      'suppliers/index',
      'suppliers/show',
      'auth/login',
      'errors/not_found',
    ]
    assert.isTrue(publicPages.every(shouldRenderOnServer))
  })

  test('ne pré-rend pas les pages derrière connexion', ({ assert }) => {
    const privatePages = [
      'dashboard/show',
      'admin/dashboard',
      'admin/products/index',
      'rfqs/index',
      'quotes/show',
      'orders/index',
      'account/show',
      'organization/members',
      'supplier/products/index',
      'quote_cart/show',
      'notifications/index',
      'onboarding/index',
    ]
    assert.isFalse(privatePages.some(shouldRenderOnServer))
  })

  test('compare le premier segment entier, pas un préfixe de texte', ({ assert }) => {
    assert.isFalse(shouldRenderOnServer('products_admin/index'))
    assert.isFalse(shouldRenderOnServer('supplier/products/index'))
    assert.isFalse(shouldRenderOnServer('authorize/show'))
  })

  test('une page vide ou inconnue reste en rendu client', ({ assert }) => {
    assert.isFalse(shouldRenderOnServer(''))
    assert.isFalse(shouldRenderOnServer('inconnue/page'))
  })

  test('chaque préfixe correspond à un dossier de pages existant', ({ assert }) => {
    const missing = SSR_PAGE_PREFIXES.filter(
      (prefix) => !existsSync(app.makePath('inertia/pages', prefix))
    )
    assert.deepEqual(missing, [])
  })
})
