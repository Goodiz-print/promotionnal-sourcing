import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button } from '#tests/browser/utils/pages'
import { seededDevUser, createMemberOf } from '#tests/utils/organizations'
import { publishedRfqWithRecipient, submittedQuote } from '#tests/browser/utils/quotes'
import Organization from '#models/organization'

/**
 * Contrôle d'accès par rôle :
 * - `member` d'une agence peut créer et envoyer une RFQ (#216) mais ne peut pas
 *   accepter ou rejeter un devis (réservé à `owner`/`admin`/`manager`) ;
 * - un utilisateur fournisseur n'a pas accès à `/fr/rfqs/new` ;
 * - un utilisateur acheteur ne peut pas accéder à `/fr/supplier/rfqs`.
 *
 * Seed `full` requis.
 */
test.group("Contrôle d'accès par rôle", (group) => {
  useBrowserApp(group, { seed: 'full' })

  test('un membre (`member`) peut accéder au formulaire de création de RFQ', async ({
    visit,
    browserContext,
  }) => {
    const member = await createMemberOf('promotionnal-sourcing', 'member')
    await browserContext.loginAs(member)
    const page = await visit('/fr/rfqs/new')
    await page.assertPath('/fr/rfqs/new')
  })

  test('un `member` ne voit pas le bouton « Accepter ce devis »', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const member = await createMemberOf('promotionnal-sourcing', 'member')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    const quote = await submittedQuote(rfq, recipient, supplierOrg)

    await browserContext.loginAs(member)
    const page = await visit(`/fr/quotes/${quote.id}`)
    // Le bouton d'acceptation ne doit pas apparaître pour un `member`
    const acceptCount = await page
      .getByRole('button', { name: 'Accepter ce devis', exact: true })
      .count()
    assert.equal(acceptCount, 0)
  })

  test('un `member` ne voit pas le bouton « Rejeter ce devis »', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const member = await createMemberOf('promotionnal-sourcing', 'member')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    const quote = await submittedQuote(rfq, recipient, supplierOrg)

    await browserContext.loginAs(member)
    const page = await visit(`/fr/quotes/${quote.id}`)
    const rejectCount = await page
      .getByRole('button', { name: 'Rejeter ce devis', exact: true })
      .count()
    assert.equal(rejectCount, 0)
  })

  test('un utilisateur fournisseur voit une page 403 sur `/fr/rfqs/new`', async ({
    visit,
    browserContext,
  }) => {
    const supplierUser = await seededDevUser('eurogoods-org')
    await browserContext.loginAs(supplierUser)
    // Un fournisseur pur n'a pas `canCreateRfq` : l'app rend une page 403
    const page = await visit('/fr/rfqs/new')
    await page.assertTextContains('body', 'Accès refusé')
  })

  test('un utilisateur acheteur voit une page 403 sur `/fr/supplier/rfqs`', async ({
    visit,
    browserContext,
  }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyerUser)
    // Un acheteur pur n'a pas `canRespondToRfq` : l'app rend une page 403
    const page = await visit('/fr/supplier/rfqs')
    await page.assertTextContains('body', 'Accès refusé')
  })

  test("un `manager` de l'agence peut clôturer une demande publiée", async ({
    visit,
    assert,
    browserContext,
  }) => {
    const manager = await createMemberOf('promotionnal-sourcing', 'manager')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)

    await browserContext.loginAs(manager)
    const page = await visit(`/fr/rfqs/${rfq.id}`)
    // Clôturer est réservé aux responsables : le manager voit le bouton et l'action aboutit
    await button(page, 'Clôturer').click()
    await page.locator('[data-confirm-dialog="confirm"]').click()
    await assertToast(page, 'Demande clôturée')
    await rfq.refresh()
    assert.equal(rfq.status, 'closed')
  })
})
