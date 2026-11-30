import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button, fillByLabel } from '#tests/browser/utils/pages'
import { lastMailLink } from '#tests/browser/utils/mail_links'
import { createSupplierOrg } from '#tests/browser/utils/supplier'
import QuoteEmailVerificationNotification from '#mails/quote_email_verification_notification'

/**
 * Espace fournisseur — profil et documents (#60, #217)
 *
 * Couvre :
 * - modification des champs du profil (délai livraison, portée, bio)
 * - ajout d'un document PDF puis suppression
 * - parcours « email de réception des devis » : saisie → mail → lien → état vérifié
 */
test.group('Espace fournisseur — Profil et documents', (group) => {
  const app = useBrowserApp(group)

  test('modifie les champs du profil et enregistre', async ({ visit, browserContext }) => {
    const { owner } = await createSupplierOrg()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/profile')
    await page.assertPath('/fr/supplier/profile')

    // Arrange : remplit quelques champs identifiables par leur libellé
    await fillByLabel(page, {
      'Délai de livraison (jours)': '7',
      'Délai de réponse (jours)': '2',
    })

    // Act : soumet le formulaire
    await button(page, 'Enregistrer le profil').click()

    // Assert : toast de succès et retour sur la page profil
    await assertToast(page, 'Profil fournisseur mis à jour.')
  })

  test('ajoute un document PDF puis le supprime', async ({ visit, browserContext }) => {
    const { owner } = await createSupplierOrg()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/profile')

    // Arrange : un PDF minimal en mémoire (entête PDF valide)
    const minimalPdf = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type /Catalog /Pages 2 0 R>>endobj\n' +
        '2 0 obj<</Type /Pages /Kids [3 0 R] /Count 1>>endobj\n' +
        '3 0 obj<</Type /Page /Parent 2 0 R /MediaBox [0 0 612 792]>>endobj\n' +
        'xref\n0 4\n0000000000 65535 f\n0000000009 00000 n\n' +
        '0000000058 00000 n\n0000000115 00000 n\n' +
        'trailer<</Size 4 /Root 1 0 R>>\nstartxref\n190\n%%EOF'
    )

    // Act : sélectionne le fichier
    await page.locator('#document-file').setInputFiles({
      name: 'catalogue-test.pdf',
      mimeType: 'application/pdf',
      buffer: minimalPdf,
    })

    await button(page, 'Ajouter').click()
    await assertToast(page, 'Document ajouté.')

    // Assert : le nom du fichier apparaît dans la liste
    await page.assertTextContains('body', 'catalogue-test.pdf')

    // Act : supprime le document
    await page.getByRole('button', { name: 'Retirer' }).first().click()
    // Dialogue de confirmation
    await page.getByRole('button', { name: 'Retirer', exact: true }).last().click()

    await assertToast(page, 'Document supprimé.')
  })

  test("définit l'email de réception, suit le lien du mail et voit l'état vérifié", async ({
    visit,
    browserContext,
  }) => {
    const { owner } = await createSupplierOrg()
    await browserContext.loginAs(owner)

    // Arrange : renseigne l'adresse dans le formulaire de profil
    const page = await visit('/fr/supplier/profile')
    const quoteEmail = 'devis@example-supplier.fr'
    await page.getByLabel('Adresse de réception des demandes', { exact: false }).fill(quoteEmail)
    await button(page, 'Enregistrer le profil').click()
    await assertToast(page, 'Profil fournisseur mis à jour.')

    // Assert : l'encart « En attente » est visible (supplier.profile.quoteEmail.pending)
    await page.assertTextContains('body', 'Adresse en attente de confirmation')

    // Act : suit le lien de vérification reçu par mail
    const verifyPath = lastMailLink(app, QuoteEmailVerificationNotification, 'quote-email/verify')
    const verifyPage = await visit(verifyPath)

    // Assert : confirmation visible après vérification (supplier.profile.quoteEmail.verifiedFlash)
    await verifyPage.assertTextContains('body', 'Adresse de réception confirmée')
  })
})
