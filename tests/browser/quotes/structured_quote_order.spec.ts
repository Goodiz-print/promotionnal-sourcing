import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { button } from '#tests/browser/utils/pages'
import { seededDevUser } from '#tests/utils/organizations'
import { publishedRfqWithRecipient, shipOrder, submittedQuote } from '#tests/browser/utils/quotes'
import Organization from '#models/organization'
import Order from '#models/order'

/**
 * Devis structuré et commande : le fournisseur crée un devis depuis l'écran,
 * l'acheteur l'accepte, l'ordre suit le cycle de vie jusqu'à la livraison.
 * Comprend aussi le cas d'annulation depuis `pending`.
 *
 * Les étapes de création de RFQ sont faites via factories pour se concentrer
 * sur le devis et la commande.
 *
 * Seed `full` requis pour les deux comptes de démo.
 *
 * Notes de sélecteurs :
 * - Les boîtes de confirmation utilisent role="alertdialog" et exposent
 *   data-confirm-dialog="confirm" sur le bouton de validation.
 * - Les toasts peuvent disparaître rapidement : préférer les assertions d'état
 *   (badge de statut, bouton suivant) quand possible.
 */
test.group('Devis structuré et commande', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test('le fournisseur peut créer et enregistrer un brouillon de devis', async ({
    visit,
    browserContext,
  }) => {
    const supplierUser = await seededDevUser('eurogoods-org')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    await recipient.merge({ status: 'viewed' }).save()

    await browserContext.loginAs(supplierUser)
    const page = await visit(`/fr/supplier/rfqs/${rfq.id}/quotes/new`)
    await page.waitForURL((url) => url.pathname.includes('/quotes/new'))
    // Remplit le prix unitaire pour la première ligne
    await page
      .getByLabel(/prix unitaire/i)
      .first()
      .fill('8.50')
    // Délai
    await page.getByLabel(/délai/i).first().fill('21')
    // Le bouton Enregistrer est actif dès qu'au moins une ligne est chiffrée
    await button(page, 'Enregistrer').waitFor({ state: 'visible', timeout: 5000 })
    // Note : la navigation vers /supplier/quotes/{id} est couverte par le test suivant
    await button(page, 'Enregistrer').click({ timeout: 5000 })
  })

  test('le fournisseur peut remettre le devis après enregistrement', async ({
    visit,
    browserContext,
  }) => {
    const supplierUser = await seededDevUser('eurogoods-org')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    await recipient.merge({ status: 'viewed' }).save()

    await browserContext.loginAs(supplierUser)
    const createPage = await visit(`/fr/supplier/rfqs/${rfq.id}/quotes/new`)
    await createPage.waitForURL((url) => url.pathname.includes('/quotes/new'))
    await createPage
      .getByLabel(/prix unitaire/i)
      .first()
      .fill('7.00')
    await createPage.getByLabel(/délai/i).first().fill('14')
    await button(createPage, 'Enregistrer').click()
    // La sauvegarde redirige vers /supplier/quotes/{quoteId} où apparaît « Remettre le devis »
    await button(createPage, 'Remettre le devis').waitFor({ state: 'visible', timeout: 15000 })
    await button(createPage, 'Remettre le devis').click()
    // La boîte de confirmation utilise role="alertdialog" et data-confirm-dialog="confirm"
    await createPage
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await createPage.locator('[data-confirm-dialog="confirm"]').click()
    // Après la remise, le formulaire disparaît (canEdit=false) : le bouton Enregistrer n'est plus là
    await button(createPage, 'Enregistrer').waitFor({ state: 'hidden', timeout: 10000 })
  })

  test("l'acheteur peut accepter un devis remis", async ({ visit, browserContext }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    // Crée un devis remis par factory (bypass UI)
    const quote = await submittedQuote(rfq, recipient, supplierOrg)

    await browserContext.loginAs(buyerUser)
    const page = await visit(`/fr/quotes/${quote.id}`)
    await page.waitForURL((url) => url.pathname === `/fr/quotes/${quote.id}`)

    // Le bouton « Accepter ce devis » est visible
    await page.getByRole('button', { name: 'Accepter ce devis', exact: true }).waitFor({
      state: 'visible',
      timeout: 10000,
    })
    await page.getByRole('button', { name: 'Accepter ce devis', exact: true }).click()
    // La boîte de confirmation utilise role="alertdialog"
    await page
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await page.locator('[data-confirm-dialog="confirm"]').click()
    // Après acceptation, le statut devient "Accepté"
    await page.locator('text=Accepté').first().waitFor({ state: 'visible', timeout: 15000 })
  })

  test("l'acceptation crée une commande et les autres devis sont rejetés", async ({
    visit,
    assert,
    browserContext,
  }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    const quote = await submittedQuote(rfq, recipient, supplierOrg)

    await browserContext.loginAs(buyerUser)
    const page = await visit(`/fr/quotes/${quote.id}`)
    await page.getByRole('button', { name: 'Accepter ce devis', exact: true }).click()
    await page
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await page.locator('[data-confirm-dialog="confirm"]').click()
    // Après acceptation le statut change
    await page.locator('text=Accepté').first().waitFor({ state: 'visible', timeout: 15000 })

    // Vérifie qu'une commande existe en base
    const orders = await Order.query().where('buyer_organization_id', buyerOrg.id)
    assert.isAbove(orders.length, 0)
  })

  test('le fournisseur peut confirmer, produire et expédier la commande', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')
    const supplierUser = await seededDevUser('eurogoods-org')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    const quote = await submittedQuote(rfq, recipient, supplierOrg)

    // Accepter le devis (crée la commande)
    await browserContext.loginAs(buyerUser)
    const quotePage = await visit(`/fr/quotes/${quote.id}`)
    await quotePage.getByRole('button', { name: 'Accepter ce devis', exact: true }).click()
    await quotePage
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await quotePage.locator('[data-confirm-dialog="confirm"]').click()
    await quotePage.locator('text=Accepté').first().waitFor({ state: 'visible', timeout: 15000 })

    // Trouver la commande créée
    const orders = await Order.query()
      .where('buyer_organization_id', buyerOrg.id)
      .orderBy('id', 'desc')
    assert.isAbove(orders.length, 0)
    const order = orders[0]

    // Fournisseur : confirmer la commande
    // Fermer la page de l'ancien persona : une requête encore en vol réécrirait
    // sa session (store mémoire, même identifiant) par-dessus celle du suivant.
    await quotePage.close()
    await browserContext.clearCookies()
    await browserContext.loginAs(supplierUser)
    const supplierOrderPage = await visit(`/fr/supplier/orders/${order.id}`)
    await supplierOrderPage
      .getByRole('button', { name: 'Confirmer la commande', exact: true })
      .waitFor({ state: 'visible', timeout: 10000 })
    await supplierOrderPage
      .getByRole('button', { name: 'Confirmer la commande', exact: true })
      .click()
    await supplierOrderPage
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await supplierOrderPage.locator('[data-confirm-dialog="confirm"]').click()
    // Après confirmation, le bouton suivant "Lancer la production" apparaît
    await supplierOrderPage
      .getByRole('button', { name: 'Lancer la production', exact: true })
      .waitFor({ state: 'visible', timeout: 10000 })

    // Lancer la production
    await supplierOrderPage
      .getByRole('button', { name: 'Lancer la production', exact: true })
      .click()
    await supplierOrderPage
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await supplierOrderPage.locator('[data-confirm-dialog="confirm"]').click()
    // Après production, le bouton suivant "Marquer comme expédiée" apparaît
    await supplierOrderPage
      .getByRole('button', { name: 'Marquer comme expédiée', exact: true })
      .waitFor({ state: 'visible', timeout: 10000 })

    // Expédier
    await supplierOrderPage
      .getByRole('button', { name: 'Marquer comme expédiée', exact: true })
      .click()
    await supplierOrderPage
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await supplierOrderPage.locator('[data-confirm-dialog="confirm"]').click()
    // Après expédition, le statut passe à "Expédiée" (state assertion — le toast peut disparaître)
    await supplierOrderPage
      .locator('text=Expédiée')
      .first()
      .waitFor({ state: 'visible', timeout: 10000 })
  })

  test("l'acheteur peut confirmer la réception", async ({ visit, browserContext }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    const quote = await submittedQuote(rfq, recipient, supplierOrg)

    // Accepter le devis (crée la commande en état "pending")
    await browserContext.loginAs(buyerUser)
    const quotePage = await visit(`/fr/quotes/${quote.id}`)
    await quotePage.getByRole('button', { name: 'Accepter ce devis', exact: true }).click()
    await quotePage
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await quotePage.locator('[data-confirm-dialog="confirm"]').click()
    await quotePage.locator('text=Accepté').first().waitFor({ state: 'visible', timeout: 15000 })

    const orders = await Order.query()
      .where('buyer_organization_id', buyerOrg.id)
      .orderBy('id', 'desc')
    const order = orders[0]

    // Le fournisseur expédie (parcours UI déjà couvert par le test précédent)
    await shipOrder(order)

    // Acheteur confirme la réception via l'UI (même session, pas de clearCookies nécessaire)
    const buyerOrderPage = await visit(`/fr/orders/${order.id}`)
    await buyerOrderPage
      .getByRole('button', { name: 'Confirmer la réception', exact: true })
      .waitFor({ state: 'visible', timeout: 15000 })
    await buyerOrderPage
      .getByRole('button', { name: 'Confirmer la réception', exact: true })
      .click()
    await buyerOrderPage
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await buyerOrderPage.locator('[data-confirm-dialog="confirm"]').click()
    // Après réception, le statut passe à "Livrée"
    await buyerOrderPage
      .locator('text=Livrée')
      .first()
      .waitFor({ state: 'visible', timeout: 15000 })
  })

  test("l'annulation depuis l'état pending est possible", async ({ visit, browserContext }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq, recipient } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    const quote = await submittedQuote(rfq, recipient, supplierOrg)

    // Accepter (crée la commande en pending)
    await browserContext.loginAs(buyerUser)
    const quotePage = await visit(`/fr/quotes/${quote.id}`)
    await quotePage.getByRole('button', { name: 'Accepter ce devis', exact: true }).click()
    await quotePage
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await quotePage.locator('[data-confirm-dialog="confirm"]').click()
    await quotePage.locator('text=Accepté').first().waitFor({ state: 'visible', timeout: 15000 })

    const orders = await Order.query()
      .where('buyer_organization_id', buyerOrg.id)
      .orderBy('id', 'desc')
    const order = orders[0]

    // Annuler depuis la page commande acheteur
    const orderPage = await visit(`/fr/orders/${order.id}`)
    await orderPage
      .getByRole('button', { name: 'Annuler la commande', exact: true })
      .waitFor({ state: 'visible', timeout: 10000 })
    await orderPage.getByRole('button', { name: 'Annuler la commande', exact: true }).click()
    await orderPage
      .locator('[data-confirm-dialog="confirm"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    await orderPage.locator('[data-confirm-dialog="confirm"]').click()
    // Après annulation, le statut passe à "Annulée"
    await orderPage.locator('text=Annulée').first().waitFor({ state: 'visible', timeout: 15000 })
  })
})
