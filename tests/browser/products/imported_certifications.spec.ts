import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import Product from '#models/product'
import Supplier from '#models/supplier'
import { OrganizationFactory } from '#database/factories/organization_factory'
import SupplierCatalogueImporter from '#services/supplier_feed/supplier_catalogue_importer'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { createOrganizationWithOwner } from '#tests/utils/organizations'
import { InMemorySupplierConnector, normalizedProduct } from '#tests/utils/supplier_feed'

const FSC_NAME = 'FSC (Forest Stewardship Council)'

/**
 * Lot 4a : les certifications annoncées par un flux fournisseur apparaissent
 * dans la section « Conformité » de la fiche (label éco : badge
 * « Éco-responsable »). La fiche passe par l'import réel, sans images.
 */
test.group('Fiche produit — certifications importées', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test('le label du flux s’affiche dans « Conformité », même après rechargement', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const importer = await app.container.make(SupplierCatalogueImporter)
    await importer.import(
      new InMemorySupplierConnector([
        normalizedProduct({ externalId: 'CERT-FSC', certificationLabels: ['FSC', 'PETA'] }),
      ]),
      { limit: 200, locale: 'fr', dryRun: false, skipImages: true }
    )
    const product = await Product.findByOrFail('externalId', 'CERT-FSC')
    // Une fiche de flux n'est publique qu'une fois rattachée à une organisation (#337).
    const organization = await OrganizationFactory.apply('supplier').create()
    const supplier = await Supplier.findOrFail(product.supplierId)
    await supplier.merge({ organizationId: organization.id }).save()
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)

    const page = await visit(`/fr/products/${product.slug}`)
    const compliance = page.getByTestId('product-compliance')
    await compliance.getByText(FSC_NAME, { exact: true }).waitFor()
    await compliance.getByText('Éco-responsable', { exact: true }).waitFor()

    await page.reload()
    await waitForHydration(page)
    await page.getByTestId('product-compliance').getByText(FSC_NAME, { exact: true }).waitFor()
    const rows = await db
      .from('product_certifications')
      .where('product_id', product.id)
      .select('source')
    assert.deepEqual(
      rows.map((row) => row.source),
      ['feed']
    )
  })
})
