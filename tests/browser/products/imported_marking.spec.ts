import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import Product from '#models/product'
import ProductMarkingPosition from '#models/product_marking_position'
import Supplier from '#models/supplier'
import SupplierCatalogueImporter from '#services/supplier_feed/supplier_catalogue_importer'
import SupplierHttpClient from '#services/supplier_feed/supplier_http_client'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { blankMarkingPositionExtras } from '#shared/helpers/supplier_feed'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { createOrganizationWithOwner } from '#tests/utils/organizations'
import { pdfBuffer } from '#tests/utils/pdf'
import {
  fakeJpeg,
  FakeSupplierHttpClient,
  InMemorySupplierConnector,
  normalizedProduct,
} from '#tests/utils/supplier_feed'

const AREA_URL = 'https://images.fixture.example/zone-face-area.jpg'
const TEMPLATE_URL = 'https://docs.fixture.example/gabarit-face.pdf'
const CELLAR_URL = /^https:\/\/cellar\.test\//

/**
 * Lot 4c : la photo et le gabarit PDF d'une zone de marquage annoncés par un
 * flux fournisseur sont copiés dans Cellar et affichés dans la section
 * « Marquage » de la fiche (vignette + lien « Gabarit »), jamais depuis l'URL
 * du fournisseur. La fiche passe par l'import réel, sans galerie.
 */
test.group('Fiche produit — zones de marquage importées', (group) => {
  useBrowserApp(group, { seed: 'full' })
  group.each.setup(async () => {
    const http = new FakeSupplierHttpClient(
      {},
      {
        [AREA_URL]: { content: await fakeJpeg(1), mimeType: 'image/jpeg' },
        [TEMPLATE_URL]: { content: pdfBuffer(2_000), mimeType: 'application/pdf' },
      }
    )
    app.container.swap(SupplierHttpClient, () => http)
    return () => app.container.restore(SupplierHttpClient)
  })

  test('la zone montre sa photo et son gabarit, même après rechargement', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const importer = await app.container.make(SupplierCatalogueImporter)
    await importer.import(
      new InMemorySupplierConnector([
        normalizedProduct({
          externalId: 'ZONE-FACE',
          images: [],
          markingPositions: [
            {
              ...blankMarkingPositionExtras(),
              name: 'Face avant',
              maxWidthMm: 60,
              maxHeightMm: 30,
              imageWithAreaUrl: AREA_URL,
              templateUrl: TEMPLATE_URL,
              techniques: [],
            },
          ],
        }),
      ]),
      { limit: 200, locale: 'fr', dryRun: false, skipImages: false }
    )
    const product = await Product.findByOrFail('externalId', 'ZONE-FACE')
    // Une fiche de flux n'est publique qu'une fois rattachée à une organisation (#337).
    const organization = await OrganizationFactory.apply('supplier').create()
    const supplier = await Supplier.findOrFail(product.supplierId)
    await supplier.merge({ organizationId: organization.id }).save()
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)

    const page = await visit(`/fr/products/${product.slug}`)
    const zone = page.getByTestId('marking-position').filter({ hasText: 'Face avant' })
    const photo = zone.getByRole('img', { name: 'Photo de la zone Face avant' })
    await photo.waitFor()
    assert.match((await photo.getAttribute('src')) ?? '', CELLAR_URL)
    const template = zone.getByRole('link', { name: 'Gabarit' })
    assert.match((await template.getAttribute('href')) ?? '', CELLAR_URL)

    await page.reload()
    await waitForHydration(page)
    await page
      .getByTestId('marking-position')
      .getByRole('img', { name: 'Photo de la zone Face avant' })
      .waitFor()
    const [position] = await ProductMarkingPosition.query().where('productId', product.id)
    assert.equal(position.imageSourceUrl, AREA_URL)
    assert.isNotNull(position.templateDocumentId)
  })
})
