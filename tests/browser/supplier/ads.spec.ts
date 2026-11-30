import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button } from '#tests/browser/utils/pages'
import { createSupplierOrgWithProduct } from '#tests/browser/utils/supplier'
import { AdCampaignFactory } from '#database/factories/ad_campaign_factory'

/**
 * Espace fournisseur — produits sponsorisés (cf. `docs/ads.md`)
 *
 * Couvre :
 * - création d'une campagne
 * - mise en pause et reprise
 * - modification de campagne
 * - suppression via dialogue de confirmation
 * - recharge du portefeuille → redirection vers la passerelle factice
 */
test.group('Espace fournisseur — Campagnes publicitaires', (group) => {
  const app = useBrowserApp(group, { adPayments: true })

  test('crée une campagne et la voit dans la liste', async ({ visit, browserContext }) => {
    const { owner, product } = await createSupplierOrgWithProduct('Stylo BIC')
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/ads/new')
    await page.assertPath('/fr/supplier/ads/new')

    // Sélectionne le produit
    await page.locator('#ad-product').selectOption({ value: String(product.id) })

    // maxCpc et dailyBudget sont pré-remplis (0,30 € et 10 €)
    await button(page, 'Lancer la campagne').click()

    await page.assertPath('/fr/supplier/ads')
    await assertToast(page, 'Campagne lancée')
    await page.assertTextContains('body', 'Stylo BIC')
  })

  test('met une campagne en pause puis la relance', async ({ visit, browserContext }) => {
    const { organization, owner, product } = await createSupplierOrgWithProduct('Badge Magnétique')
    await AdCampaignFactory.merge({
      organizationId: organization.id,
      productId: product.id,
    }).create()

    await browserContext.loginAs(owner)

    // Mise en pause puis reprise sur la même page : le libellé du bouton
    // reflète l'état servi par le serveur après chaque visite Inertia.
    const page = await visit('/fr/supplier/ads')
    await page.getByRole('button', { name: 'Mettre en pause' }).first().click()
    await page.getByRole('button', { name: 'Reprendre' }).first().waitFor()

    await page.getByRole('button', { name: 'Reprendre' }).first().click()
    await page.getByRole('button', { name: 'Mettre en pause' }).first().waitFor()
  })

  test('modifie une campagne', async ({ visit, browserContext }) => {
    const { organization, owner, product } = await createSupplierOrgWithProduct('Tasse Céramique')
    const campaign = await AdCampaignFactory.merge({
      organizationId: organization.id,
      productId: product.id,
    }).create()

    await browserContext.loginAs(owner)
    const page = await visit(`/fr/supplier/ads/${campaign.id}/edit`)

    // Change le budget quotidien
    const budgetInput = page.getByLabel('Budget quotidien (€)')
    await budgetInput.clear()
    await budgetInput.fill('15')

    await button(page, 'Enregistrer').click()
    await page.assertPath('/fr/supplier/ads')
    await assertToast(page, 'Campagne mise à jour')
  })

  test('supprime une campagne via la boîte de confirmation', async ({ visit, browserContext }) => {
    const { organization, owner, product } = await createSupplierOrgWithProduct('Clé USB')
    await AdCampaignFactory.merge({
      organizationId: organization.id,
      productId: product.id,
    }).create()

    await browserContext.loginAs(owner)
    const page = await visit('/fr/supplier/ads')
    await page.assertTextContains('body', 'Clé USB')

    await page.getByRole('button', { name: 'Supprimer' }).first().click()
    // Confirme dans la boîte de dialogue
    await page.getByRole('button', { name: 'Supprimer', exact: true }).last().click()

    await assertToast(page, 'Campagne supprimée')
  })

  test('la recharge du portefeuille redirige vers la passerelle factice', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const { owner } = await createSupplierOrgWithProduct('Produit Test Wallet')
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/ads')

    // Intercepte la navigation externe avant qu'elle ne parte vers l'URL factice
    // (https://pay.test/session n'existe pas vraiment)
    await page.route('https://pay.test/**', (route) =>
      route.fulfill({ status: 200, body: 'fake-checkout' })
    )

    // Soumet le formulaire de recharge (montant par défaut = 50 €)
    await button(page, 'Recharger').click()

    // Le serveur renvoie vers l'URL de checkout de la passerelle (servie par `page.route`)
    await page.waitForURL('https://pay.test/**')
    assert.lengthOf(app.adPayments.checkouts, 1)
  })
})
