import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { button } from '#tests/browser/utils/pages'
import { createSupplierOrg } from '#tests/browser/utils/supplier'
import { subscribeOrganization } from '#tests/utils/organizations'
import { RfqFactory } from '#database/factories/rfq_factory'
import { RfqSupplierFactory } from '#database/factories/rfq_supplier_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import BillingProfile from '#models/billing_profile'

/**
 * Espace fournisseur — abonnements (cf. `docs/abonnements.md`)
 *
 * Couvre :
 * - page tarifs (non abonné → formule gratuit active)
 * - checkout : redirection vers la passerelle de facturation factice
 * - portail de facturation : redirection vers le portail factice
 * - effet abonnement sur la fiche RFQ (#220) : non abonné = agence anonyme
 */
test.group('Espace fournisseur — Abonnement', (group) => {
  const app = useBrowserApp(group, { billing: true })

  test('affiche la page tarifs avec la formule gratuit pour un non abonné', async ({
    visit,
    browserContext,
  }) => {
    const { owner } = await createSupplierOrg()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/subscription')
    await page.assertPath('/fr/supplier/subscription')

    // La page tarifs affiche les trois formules
    await page.assertTextContains('body', 'Gratuit')
    await page.assertTextContains('body', 'Business')
    await page.assertTextContains('body', 'Premium')

    // La formule courante est « Gratuit »
    await page.assertTextContains('body', 'Formule actuelle')
  })

  test('le checkout redirige vers la passerelle factice', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const { owner } = await createSupplierOrg()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/subscription')

    // Intercepte la navigation externe vers la page de paiement factice
    await page.route('https://billing.test/**', (route) =>
      route.fulfill({ status: 200, body: 'fake-billing' })
    )

    // Clique sur « Souscrire » de la première formule payante
    const subscribeButtons = page.getByRole('button', { name: 'Souscrire' })
    await subscribeButtons.first().click()

    // Le serveur renvoie vers l'URL de checkout de la passerelle (servie par `page.route`)
    await page.waitForURL('https://billing.test/**')
    assert.lengthOf(app.billing.checkouts, 1)
  })

  test('le portail redirige vers la passerelle factice', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const { organization, owner } = await createSupplierOrg()

    // Crée un profil de facturation avec un client Stripe (condition du portail)
    await BillingProfile.create({
      organizationId: organization.id,
      stripeCustomerId: 'cus_test_portal',
    })
    // Abonne l'organisation pour que la page montre le bouton portail
    await subscribeOrganization(organization)

    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/subscription')

    // Intercepte la navigation externe
    await page.route('https://billing.test/**', (route) =>
      route.fulfill({ status: 200, body: 'fake-portal' })
    )

    // Clique sur « Gérer mon abonnement »
    await button(page, 'Gérer mon abonnement').click()

    await page.waitForURL('https://billing.test/**')
    assert.lengthOf(app.billing.portals, 1)
  })

  test("un fournisseur non abonné voit l'agence anonymisée sur une fiche RFQ", async ({
    visit,
    browserContext,
  }) => {
    const { organization, owner } = await createSupplierOrg()

    // Prépare une agence et une demande de devis envoyée au fournisseur
    const buyerOrg = await OrganizationFactory.create()
    const rfq = await RfqFactory.apply('published')
      .merge({ buyerOrganizationId: buyerOrg.id })
      .create()
    await RfqSupplierFactory.apply('sent')
      .merge({ rfqId: rfq.id, supplierOrganizationId: organization.id })
      .create()

    await browserContext.loginAs(owner)
    const page = await visit(`/fr/supplier/rfqs/${rfq.id}`)

    // Non abonné : l'encart d'upsell est visible à la place du nom de l'agence
    await page.assertTextContains('body', "Abonnez-vous pour connaître l'agence")
  })

  test("un fournisseur abonné voit le nom de l'agence sur la fiche RFQ", async ({
    visit,
    browserContext,
  }) => {
    const { organization, owner } = await createSupplierOrg()
    await subscribeOrganization(organization)

    const buyerOrg = await OrganizationFactory.merge({ name: 'Agence Visible' }).create()
    const rfq = await RfqFactory.apply('published')
      .merge({ buyerOrganizationId: buyerOrg.id })
      .create()
    await RfqSupplierFactory.apply('sent')
      .merge({ rfqId: rfq.id, supplierOrganizationId: organization.id })
      .create()

    await browserContext.loginAs(owner)
    const page = await visit(`/fr/supplier/rfqs/${rfq.id}`)

    // Abonné : le nom de l'agence est visible
    await page.assertTextContains('body', 'Agence Visible')
  })
})
