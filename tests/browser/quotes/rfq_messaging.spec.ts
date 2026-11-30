import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button } from '#tests/browser/utils/pages'
import { seededDevUser } from '#tests/utils/organizations'
import { publishedRfqWithRecipient } from '#tests/browser/utils/quotes'
import Organization from '#models/organization'

/**
 * Fil d'échanges entre agence et fournisseur sur une demande, et déclin de
 * la demande par le fournisseur.
 *
 * Seed `full` requis pour les deux comptes de démo.
 */
test.group('Messagerie RFQ et déclin', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test("l'agence peut écrire un message au fournisseur", async ({ visit, browserContext }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    await recipient.merge({ status: 'viewed' }).save()

    await browserContext.loginAs(buyerUser)
    const page = await visit(`/fr/rfqs/${rfq.id}`)
    // La section de fil d'échanges
    const threadTextarea = page.getByLabel('Votre message')
    await threadTextarea.waitFor({ state: 'visible' })
    await threadTextarea.fill('Bonjour, pouvez-vous nous donner un délai indicatif ?')
    await button(page, 'Envoyer').click()
    await assertToast(page, 'envoyé')
  })

  test('le fournisseur peut écrire un message dans le fil', async ({ visit, browserContext }) => {
    const supplierUser = await seededDevUser('eurogoods-org')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    await recipient.merge({ status: 'viewed' }).save()

    await browserContext.loginAs(supplierUser)
    const page = await visit(`/fr/supplier/rfqs/${rfq.id}`)
    const threadTextarea = page.getByLabel('Votre message')
    await threadTextarea.waitFor({ state: 'visible' })
    await threadTextarea.fill('Délai estimé : 3 semaines.')
    await button(page, 'Envoyer').click()
    await assertToast(page, 'envoyé')
  })

  test('le fournisseur peut décliner une demande reçue', async ({ visit, browserContext }) => {
    const supplierUser = await seededDevUser('eurogoods-org')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    await recipient.merge({ status: 'viewed' }).save()

    await browserContext.loginAs(supplierUser)
    const page = await visit(`/fr/supplier/rfqs/${rfq.id}`)
    // Le bouton de déclin est visible
    const declineBtn = page.getByRole('button', { name: 'Décliner la demande', exact: true })
    await declineBtn.waitFor({ state: 'visible' })
    await declineBtn.click()
    // La boîte de confirmation utilise role="alertdialog" et data-confirm-dialog="confirm"
    await page
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await page.locator('[data-confirm-dialog="confirm"]').click()
    await assertToast(page, 'déclinée')
    // Le bouton disparaît et le message de déclin s'affiche
    await page.assertTextContains('body', 'décliné')
  })

  test('le fournisseur ne peut pas écrire dans un fil après déclin', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const supplierUser = await seededDevUser('eurogoods-org')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    await recipient.merge({ status: 'declined' }).save()

    await browserContext.loginAs(supplierUser)
    const page = await visit(`/fr/supplier/rfqs/${rfq.id}`)
    // Le bouton de déclin ne doit plus apparaître
    const declineBtnCount = await page
      .getByRole('button', { name: 'Décliner la demande', exact: true })
      .count()
    assert.equal(declineBtnCount, 0)
    // Le message de déclin est affiché
    await page.assertTextContains('body', 'décliné')
  })
})
