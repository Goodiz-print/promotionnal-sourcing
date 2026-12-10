import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { SupplierFactory } from '#database/factories/supplier_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { createOrganizationWithOwner } from '#tests/utils/organizations'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'

/** HTML brut d'un chemin, tel que le serveur l'envoie (avant tout JavaScript), avec la session du contexte. */
async function rawHtml(page: Page, path: string): Promise<string> {
  const response = await page.context().request.get(new URL(path, page.url()).toString())
  return response.text()
}

/**
 * #347 — le SSR Inertia ne sert que les pages publiques : une page connectée
 * part sans HTML pré-rendu mais doit s'afficher et s'hydrater côté client.
 */
test.group('Rendu serveur limité aux pages publiques', (group) => {
  useBrowserApp(group)

  test('une page publique sert du HTML pré-rendu', async ({ visit, assert }) => {
    const page = await visit('/fr/login')
    const html = await rawHtml(page, '/fr/login')
    assert.include(html, '<h1')
    assert.include(html, 'Saisissez vos identifiants')
  })

  test('la fiche produit publique est pré-rendue côté serveur', async ({ visit, assert }) => {
    const organization = await OrganizationFactory.apply('supplier').create()
    const supplier = await SupplierFactory.merge({ organizationId: organization.id }).create()
    const product = await ProductFactory.merge({
      supplierId: supplier.id,
      slug: 'ssr-fiche-produit',
    })
      .with('category')
      .create()

    const page = await visit(`/fr/products/${product.slug}`)
    const html = await rawHtml(page, `/fr/products/${product.slug}`)

    // Le titre (nom, à défaut le slug) est dans le HTML brut : rendu par le serveur.
    assert.match(html, /<h1[^>]*>[^<]*ssr-fiche-produit/)
  })

  test('une page connectée est rendue côté client seulement', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)
    const page = await visit('/fr/dashboard')

    const html = await rawHtml(page, '/fr/dashboard')
    assert.include(html, 'data-page=')
    assert.notInclude(html, '<h1')

    await page.assertPath('/fr/dashboard')
    await page.getByRole('heading', { level: 1, name: 'Tableau de bord' }).waitFor()
  })
})
