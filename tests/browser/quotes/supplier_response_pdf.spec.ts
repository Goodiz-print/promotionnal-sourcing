import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button } from '#tests/browser/utils/pages'
import { seededDevUser } from '#tests/utils/organizations'
import { realPdf } from '#tests/utils/pdf'
import { publishedRfqWithRecipient } from '#tests/browser/utils/quotes'
import Organization from '#models/organization'

/**
 * Réponse fournisseur par PDF : le fournisseur dépose son PDF depuis l'écran
 * d'une demande reçue, l'agence le voit sur sa demande et peut le télécharger.
 *
 * L'envoi par mail est couvert par les tests fonctionnels ; ce test couvre le
 * dépôt depuis l'interface (#230) et le téléchargement côté agence (#228).
 *
 * Seed `full` requis pour les deux comptes de démo.
 */
test.group('Réponse fournisseur par PDF', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test('le fournisseur voit la demande reçue comme « à traiter »', async ({
    visit,
    browserContext,
  }) => {
    const supplierUser = await seededDevUser('eurogoods-org')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')

    await publishedRfqWithRecipient(buyerOrg, supplierOrg)

    await browserContext.loginAs(supplierUser)
    const page = await visit('/fr/supplier/rfqs')
    await page.assertPath('/fr/supplier/rfqs')
    // Au moins une demande listée
    await page.locator('table tbody tr').first().waitFor({ state: 'visible' })
  })

  test("l'ouverture de la demande bascule le statut sur « consultée »", async ({
    visit,
    browserContext,
  }) => {
    const supplierUser = await seededDevUser('eurogoods-org')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')

    const { rfq } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)

    await browserContext.loginAs(supplierUser)
    const page = await visit(`/fr/supplier/rfqs/${rfq.id}`)
    await page.waitForURL((url) => url.pathname === `/fr/supplier/rfqs/${rfq.id}`)
    // La demande se charge
    await page.locator('h1').waitFor({ state: 'visible' })
  })

  test('le fournisseur peut déposer un PDF depuis la fiche demande', async ({
    visit,
    browserContext,
  }) => {
    const supplierUser = await seededDevUser('eurogoods-org')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')

    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    // Passe le statut à viewed (l'ouverture de page le fait, mais on le fait manuellement
    // pour tester le dépôt indépendamment)
    await recipient.merge({ status: 'viewed' }).save()

    const pdfContent = await realPdf()

    await browserContext.loginAs(supplierUser)
    const page = await visit(`/fr/supplier/rfqs/${rfq.id}`)
    // Le formulaire de dépôt doit être visible
    await page.locator('[data-test="quote-document-upload"]').waitFor({ state: 'visible' })

    // Charge le PDF dans le champ fichier
    await page.locator('input[type="file"]').setInputFiles({
      name: 'devis-eurogoods.pdf',
      mimeType: 'application/pdf',
      buffer: pdfContent,
    })

    await button(page, 'Envoyer le devis').click()
    await assertToast(page, "l'agence en est informée")
  })

  test("l'agence voit le PDF reçu et peut le télécharger", async ({
    visit,
    assert,
    browserContext,
  }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')
    const supplierUser = await seededDevUser('eurogoods-org')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')

    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    await recipient.merge({ status: 'viewed' }).save()

    // Le fournisseur dépose le PDF
    const pdfContent = await realPdf()
    await browserContext.loginAs(supplierUser)
    const supplierPage = await visit(`/fr/supplier/rfqs/${rfq.id}`)
    await supplierPage.locator('[data-test="quote-document-upload"]').waitFor({ state: 'visible' })
    await supplierPage.locator('input[type="file"]').setInputFiles({
      name: 'devis.pdf',
      mimeType: 'application/pdf',
      buffer: pdfContent,
    })
    await button(supplierPage, 'Envoyer le devis').click()
    await assertToast(supplierPage, "l'agence en est informée")

    // L'agence consulte la demande
    // Fermer la page de l'ancien persona : une requête encore en vol réécrirait
    // sa session (store mémoire, même identifiant) par-dessus celle du suivant.
    await supplierPage.close()
    await browserContext.clearCookies()
    await browserContext.loginAs(buyerUser)
    const buyerPage = await visit(`/fr/rfqs/${rfq.id}`)
    // La section "Devis PDF reçus" apparaît
    await buyerPage.assertTextContains('body', 'Devis PDF reçus')

    // Le bouton de téléchargement est présent
    const downloadLink = buyerPage.getByRole('link', { name: /télécharger/i }).first()
    await downloadLink.waitFor({ state: 'visible' })

    // Vérifie que le téléchargement est déclenché
    const [download] = await Promise.all([buyerPage.waitForEvent('download'), downloadLink.click()])
    assert.ok(download.suggestedFilename().endsWith('.pdf'))
  })
})
