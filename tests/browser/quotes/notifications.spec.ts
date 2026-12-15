import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { button } from '#tests/browser/utils/pages'
import { seededDevUser } from '#tests/utils/organizations'
import { publishedRfqWithRecipient } from '#tests/browser/utils/quotes'
import Organization from '#models/organization'
import { NotificationFactory } from '#database/factories/notification_factory'

/**
 * Notifications in-app : la pastille se met à jour après une action fournisseur,
 * la page /fr/notifications liste les notifications, et on peut les marquer
 * comme lues.
 *
 * Seed `full` requis.
 */
test.group('Notifications in-app', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test('la pastille affiche le nombre de notifications non lues', async ({
    visit,
    browserContext,
  }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')

    // Crée deux notifications directement en base pour le compte
    await NotificationFactory.merge({
      userId: buyerUser.id,
      type: 'quote.received',
      data: { quoteId: 1, rfqTitle: 'Test', supplierName: 'EuroGoods' },
      readAt: null,
    }).createMany(2)

    await browserContext.loginAs(buyerUser)
    const page = await visit('/fr/dashboard')
    // La pastille est visible et affiche 2
    await page.locator('[data-testid="unread-badge"]').waitFor({ state: 'visible' })
    await page.assertTextContains('[data-testid="unread-badge"]', '2')
  })

  test('la page notifications liste les notifications non lues', async ({
    visit,
    browserContext,
  }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')

    await NotificationFactory.merge({
      userId: buyerUser.id,
      type: 'rfq.responded',
      data: { rfqId: 1, rfqTitle: 'Mugs Salon 2027', supplierName: 'EuroGoods', messageId: 999 },
      readAt: null,
    }).create()

    await browserContext.loginAs(buyerUser)
    const page = await visit('/fr/notifications')
    await page.assertPath('/fr/notifications')
    await page.assertTextContains('body', 'Mugs Salon 2027')
  })

  test('ouvrir une notification la marque lue et mène à sa demande', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const supplierOrg = await Organization.findByOrFail('slug', 'eurogoods-org')
    const { rfq } = await publishedRfqWithRecipient(buyerOrg, supplierOrg)
    const notification = await NotificationFactory.merge({
      userId: buyerUser.id,
      type: 'rfq.responded',
      data: { rfqId: rfq.id, rfqTitle: rfq.title, supplierName: 'EuroGoods', messageId: 998 },
      readAt: null,
    }).create()

    await browserContext.loginAs(buyerUser)
    const page = await visit('/fr/notifications')
    await page.locator('[data-testid="unread-badge"]').waitFor({ state: 'visible' })
    await page.locator('[data-testid="notification-item"]').first().click()

    // Le serveur marque la notification lue puis redirige vers la demande concernée
    await page.waitForURL(`**/fr/rfqs/${rfq.id}`)
    await page.locator('[data-testid="unread-badge"]').waitFor({ state: 'hidden' })
    await notification.refresh()
    assert.isNotNull(notification.readAt)
  })

  test('« Tout marquer comme lu » efface la pastille', async ({ visit, browserContext }) => {
    const buyerUser = await seededDevUser('promotionnal-sourcing')

    // messageId différent pour chaque notification : la contrainte unique porte sur (userId, type, messageId)
    await NotificationFactory.merge({
      userId: buyerUser.id,
      type: 'rfq.responded',
      data: { rfqId: 1, rfqTitle: 'Casquettes', supplierName: 'Iberia Gifts', messageId: 991 },
      readAt: null,
    }).create()
    await NotificationFactory.merge({
      userId: buyerUser.id,
      type: 'rfq.responded',
      data: { rfqId: 1, rfqTitle: 'Casquettes', supplierName: 'Iberia Gifts', messageId: 992 },
      readAt: null,
    }).create()
    await NotificationFactory.merge({
      userId: buyerUser.id,
      type: 'rfq.responded',
      data: { rfqId: 1, rfqTitle: 'Casquettes', supplierName: 'Iberia Gifts', messageId: 993 },
      readAt: null,
    }).create()

    await browserContext.loginAs(buyerUser)
    const page = await visit('/fr/notifications')
    await button(page, 'Tout marquer comme lu').click()
    // La pastille doit disparaître
    await page.locator('[data-testid="unread-badge"]').waitFor({ state: 'hidden', timeout: 5_000 })
  })

  test("la remise d'un devis incrémente la pastille de l'acheteur", async ({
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

    // Acheteur : aucune notification non lue avant la remise (pastille absente à zéro)
    await browserContext.loginAs(buyerUser)
    let buyerPage = await visit('/fr/dashboard')
    assert.equal(await buyerPage.locator('[data-testid="unread-badge"]').count(), 0)

    // Fournisseur crée et remet un devis
    // Fermer la page de l'ancien persona : une requête encore en vol réécrirait
    // sa session (store mémoire, même identifiant) par-dessus celle du suivant.
    await buyerPage.close()
    await browserContext.clearCookies()
    await browserContext.loginAs(supplierUser)
    const supplierPage = await visit(`/fr/supplier/rfqs/${rfq.id}/quotes/new`)
    await supplierPage
      .getByLabel(/prix unitaire/i)
      .first()
      .fill('6.00')
    await supplierPage.getByLabel(/délai/i).first().fill('10')
    await button(supplierPage, 'Enregistrer').click()
    // State assertion : « Remettre le devis » apparaît après la sauvegarde (plus robuste qu'un toast)
    await button(supplierPage, 'Remettre le devis').waitFor({ state: 'visible', timeout: 15000 })
    await button(supplierPage, 'Remettre le devis').click()
    // La boîte de confirmation utilise role="alertdialog" et data-confirm-dialog="confirm"
    const confirmBtn = supplierPage.locator('[data-confirm-dialog="confirm"]')
    await confirmBtn.waitFor({ state: 'visible', timeout: 10000 })
    await confirmBtn.click()
    // State assertion : « Remettre le devis » disparaît une fois le devis remis
    await button(supplierPage, 'Remettre le devis').waitFor({ state: 'hidden', timeout: 10000 })

    // Acheteur : la pastille compte la notification « devis reçu »
    await supplierPage.close()
    await browserContext.clearCookies()
    await browserContext.loginAs(buyerUser)
    buyerPage = await visit('/fr/dashboard')
    const badge = buyerPage.locator('[data-testid="unread-badge"]')
    await badge.waitFor({ state: 'visible' })
    const badgeText = await badge.textContent()
    assert.equal(badgeText?.trim(), '1')
  })
})
