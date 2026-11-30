import { test } from '@japa/runner'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { subscribeOrganization } from '#tests/utils/organizations'
import { createSupplierWithProducts, recordViews } from '#tests/utils/supplier_insights'

/**
 * Espace fournisseur — consultations (#239)
 *
 * Couvre :
 * - non abonné : compteurs visibles, identités masquées, encart d'upsell
 * - abonné : compteurs + liste des agences
 */
test.group('Espace fournisseur — Consultations', (group) => {
  useBrowserApp(group)

  test("non abonné : voit les compteurs mais pas les identités d'agences", async ({
    visit,
    browserContext,
  }) => {
    // Arrange : fournisseur avec un produit qui a reçu des vues
    const { owner, products } = await createSupplierWithProducts(['Mug Publicitaire'])
    await recordViews({ targetId: products[0].id, times: 3 })

    await browserContext.loginAs(owner)
    const page = await visit('/fr/supplier/insights')
    await page.assertPath('/fr/supplier/insights')

    // Les compteurs sont présents
    await page.assertTextContains('body', 'Consultations de produits')

    // L'encart d'upsell est affiché (l'org n'est pas abonnée)
    await page.assertTextContains('body', "Abonnez-vous pour connaître l'agence")

    // La section « Agences » n'est PAS montée (la page ne l'envoie pas)
    await page.assertElementsCount('[data-testid="insights-agencies-table"]', 0)
  })

  test('abonné : voit les compteurs et la liste des agences', async ({ visit, browserContext }) => {
    // Arrange : fournisseur abonné avec des vues d'une agence connue
    const { organization, owner, products } = await createSupplierWithProducts([
      'Carnet Personnalisé',
    ])
    await subscribeOrganization(organization)

    // Vue d'une agence connue (organizationId non null = agence identifiée)
    const agency = await OrganizationFactory.create()
    await recordViews({ targetId: products[0].id, organizationId: agency.id, times: 2 })

    await browserContext.loginAs(owner)
    const page = await visit('/fr/supplier/insights')

    // Les compteurs sont présents
    await page.assertTextContains('body', 'Consultations de produits')

    // La table des agences est visible
    await page.assertTextContains('body', 'Agences qui vous ont consulté')
    await page.assertElementsCount('[data-testid="insights-agencies-table"]', 1)

    // L'encart d'upsell n'est pas affiché
    // (en utilisant le count=0 pour le composant upsell spécifique)
    await page.assertElementsCount('[data-testid="insights-upsell"]', 0)
  })
})
