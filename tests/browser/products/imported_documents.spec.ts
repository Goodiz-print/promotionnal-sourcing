import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import Product from '#models/product'
import ProductDocument from '#models/product_document'
import Supplier from '#models/supplier'
import SupplierCatalogueImporter from '#services/supplier_feed/supplier_catalogue_importer'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { createOrganizationWithOwner } from '#tests/utils/organizations'
import { pdfBuffer } from '#tests/utils/pdf'
import {
  FakeSupplierHttpClient,
  InMemorySupplierConnector,
  normalizedProduct,
} from '#tests/utils/supplier_feed'

const FSC_URL = 'https://docs.fixture.example/fsc.pdf'

/**
 * Lot 4b : un PDF annoncé par un flux fournisseur est copié dans Cellar et
 * listé dans la section « Fiche technique » de la fiche, avec un lien vers sa
 * copie (jamais vers l'URL du fournisseur). La fiche passe par l'import réel,
 * sans images.
 */
test.group('Fiche produit — documents importés', (group) => {
  const browserApp = useBrowserApp(group, { seed: 'full' })
  group.each.setup(() => {
    const http = new FakeSupplierHttpClient(
      {},
      { [FSC_URL]: { content: pdfBuffer(2_000), mimeType: 'application/pdf' } }
    )
    app.container.swap(SupplierHttpClient, () => http)
    return () => app.container.restore(SupplierHttpClient)
  })

  test('le PDF du flux s’affiche dans « Fiche technique », même après rechargement', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const importer = await app.container.make(SupplierCatalogueImporter)
    await importer.import(
      new InMemorySupplierConnector([
        normalizedProduct({
          externalId: 'DOC-FSC',
          documents: [{ url: FSC_URL, type: 'certificate', name: 'Certificat FSC' }],
        }),
      ]),
      { limit: 200, locale: 'fr', dryRun: false, skipImages: true }
    )
    const product = await Product.findByOrFail('externalId', 'DOC-FSC')
    // Une fiche de flux n'est publique qu'une fois rattachée à une organisation (#337).
    const organization = await OrganizationFactory.apply('supplier').create()
    const supplier = await Supplier.findOrFail(product.supplierId)
    await supplier.merge({ organizationId: organization.id }).save()
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)

    const page = await visit(`/fr/products/${product.slug}`)
    const link = page.getByRole('link', { name: 'Certificat FSC' })
    await link.waitFor()
    assert.match((await link.getAttribute('href')) ?? '', /^https:\/\/cellar\.test\//)

    await page.reload()
    await waitForHydration(page)
    await page.getByRole('link', { name: 'Certificat FSC' }).waitFor()
    const [document] = await ProductDocument.query().where('productId', product.id)
    assert.equal(document.sourceUrl, FSC_URL)
    assert.lengthOf(browserApp.storage.puts, 1)
  })
})
