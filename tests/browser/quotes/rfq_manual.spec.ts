import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button } from '#tests/browser/utils/pages'
import { seededDevUser } from '#tests/utils/organizations'

/**
 * Formulaire de demande de devis (RFQ) manuel : création d'un brouillon,
 * publication, envoi aux destinataires, prolongation d'échéance, clôture.
 *
 * Seed `full` : fournisseurs eurogoods, nordic-promo, iberia-gifts disponibles
 * comme destinataires.
 *
 * Notes de sélecteurs :
 * - Le bouton de validation sur la page de CRÉATION est « Créer le brouillon »
 *   (rfq.create.submit), pas « Enregistrer » (rfq.actions.save, utilisé à l'édition).
 * - Les labels avec `*` (obligatoire) ont l'astérisque dans un `<span aria-hidden>`,
 *   donc getByLabel sans `exact: true` est requis pour les trouver.
 */
test.group('Demande de devis manuelle', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test("la page de création d'une demande se charge", async ({ visit, browserContext }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    const page = await visit('/fr/rfqs/new')
    await page.assertPath('/fr/rfqs/new')
    await page.locator('h1').waitFor({ state: 'visible', timeout: 10000 })
  })

  test('un brouillon est créé avec au moins une ligne', async ({ visit, browserContext }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    const page = await visit('/fr/rfqs/new')

    // Les labels ont un astérisque aria-hidden : exact=false requis
    await page.getByLabel('Titre').fill('Gobelets personnalisés Salon 2027')
    await page.getByLabel('Désignation').fill('Gobelet 50 cl')
    await page.getByLabel('Quantité').first().fill('200')
    await button(page, 'Créer le brouillon').click()

    // Redirige vers la fiche de la demande
    await page.waitForURL((url) => /\/fr\/rfqs\/\d+/.test(url.pathname), { timeout: 15000 })
    await page.assertTextContains('h1', 'Gobelets personnalisés')
  })

  test('un brouillon peut être publié puis envoyé aux destinataires', async ({
    visit,
    browserContext,
  }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    const page = await visit('/fr/rfqs/new')

    await page.getByLabel('Titre').fill('Stylos Noël 2027')
    await page.getByLabel('Désignation').fill('Stylo bille publicitaire')
    await page.getByLabel('Quantité').first().fill('500')
    await page.getByRole('checkbox', { name: 'EuroGoods', exact: true }).check()
    await createDraft(page)

    await button(page, 'Publier').click()
    await assertToast(page, 'Demande publiée')

    await button(page, 'Envoyer aux destinataires').click()
    await assertToast(page, 'Demande envoyée à 1 fournisseur')
    await button(page, 'Envoyer aux destinataires').waitFor({ state: 'hidden' })
  })

  test("la prolongation d'échéance met à jour la date", async ({ visit, browserContext }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    const page = await visit('/fr/rfqs/new')

    await page.getByLabel('Titre').fill('Mugs prolongation test')
    await page.getByLabel('Désignation').fill('Mug céramique')
    await page.getByLabel('Quantité').first().fill('100')
    await createDraft(page)
    // La section de prolongation n'apparaît qu'une fois la demande publiée
    await button(page, 'Publier').click()
    await assertToast(page, 'Demande publiée')

    // Le bouton Prolonger est désactivé tant que le champ est vide
    const extendInput = page.locator('#rfq-extend-deadline')
    await extendInput.fill('2028-01-31')
    await button(page, "Prolonger l'échéance").click()
    await assertToast(page, 'prolongée')
  })

  test("la clôture d'une demande publiée la ferme", async ({ visit, browserContext }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    const page = await visit('/fr/rfqs/new')

    await page.getByLabel('Titre').fill('Casquettes clôture test')
    await page.getByLabel('Désignation').fill('Casquette 6 panneaux')
    await page.getByLabel('Quantité').first().fill('50')
    await createDraft(page)
    await button(page, 'Publier').click()
    await assertToast(page, 'Demande publiée')

    // Clôturer est réservé aux responsables (owner ici), après confirmation
    await button(page, 'Clôturer').click()
    await page.locator('[data-confirm-dialog="confirm"]').click()
    await assertToast(page, 'Demande clôturée')
    await button(page, 'Clôturer').waitFor({ state: 'hidden' })
  })
})

/** Soumet le formulaire de création et attend la fiche du brouillon. */
async function createDraft(page: Page): Promise<void> {
  await button(page, 'Créer le brouillon').click()
  await page.waitForURL((url) => /\/fr\/rfqs\/\d+$/.test(url.pathname), { timeout: 15_000 })
}
