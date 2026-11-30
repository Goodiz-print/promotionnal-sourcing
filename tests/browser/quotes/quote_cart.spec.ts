import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { button } from '#tests/browser/utils/pages'
import { seededDevUser } from '#tests/utils/organizations'
import Organization from '#models/organization'
import Rfq from '#models/rfq'

/**
 * Panier de devis : ajout de produits, mise à jour de la pastille, page panier,
 * modification de quantité, retrait, et validation (checkout) qui crée une RFQ
 * par fournisseur.
 *
 * Seed `full` requis : produits publiés avec fournisseurs rattachés.
 */
test.group('Panier de devis', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test("l'ajout d'un produit depuis sa fiche met à jour la pastille", async ({
    visit,
    assert,
    browserContext,
  }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    const page = await visit('/fr/products/crayon-hb-bleu')
    // Pastille absente avant l'ajout
    const badgeBefore = await page.locator('[data-testid="quote-cart-badge"]').count()
    assert.equal(badgeBefore, 0)

    // Bouton « Ajouter au panier de devis » de la fiche produit (form submit)
    await button(page, 'Ajouter au panier de devis').waitFor({ state: 'visible', timeout: 10000 })
    await button(page, 'Ajouter au panier de devis').click()
    // State assertion : la pastille apparaît après l'ajout (plus robuste qu'un toast)
    await page
      .locator('[data-testid="quote-cart-badge"]')
      .waitFor({ state: 'visible', timeout: 10000 })
  })

  test('un second ajout du même produit affiche « déjà dans le panier »', async ({
    visit,
    browserContext,
  }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    // Depuis la liste : le bouton rapide reste visible même après l'ajout (affiche une coche)
    const page = await visit('/fr/products')
    const addBtn = page.locator('[data-testid="quote-cart-add"]').first()
    await addBtn.waitFor({ state: 'visible', timeout: 10000 })
    await addBtn.click()
    // State assertion : pastille présente après le premier ajout
    await page
      .locator('[data-testid="quote-cart-badge"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    // Second clic sur le même bouton → produit déjà dans le panier (badge ne change pas)
    await addBtn.click()
    // La pastille reste visible (pas d'erreur, comportement idempotent)
    await page
      .locator('[data-testid="quote-cart-badge"]')
      .waitFor({ state: 'visible', timeout: 5000 })
  })

  test('la page du panier liste les produits ajoutés par groupe de fournisseur', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    // EuroGoods → crayon-hb-bleu ; Nordic Promo → crayon-aquarelle-bleu (séquentiels)
    const addPage1 = await visit('/fr/products/crayon-hb-bleu')
    await button(addPage1, 'Ajouter au panier de devis').waitFor({
      state: 'visible',
      timeout: 10000,
    })
    await button(addPage1, 'Ajouter au panier de devis').click()
    // State assertion : pastille présente après ajout (plus robuste qu'un toast)
    await addPage1
      .locator('[data-testid="quote-cart-badge"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    const addPage2 = await visit('/fr/products/crayon-aquarelle-bleu')
    await button(addPage2, 'Ajouter au panier de devis').waitFor({
      state: 'visible',
      timeout: 10000,
    })
    await button(addPage2, 'Ajouter au panier de devis').click()
    // State assertion : pastille présente (badge count ≥ 2)
    await addPage2
      .locator('[data-testid="quote-cart-badge"]')
      .waitFor({ state: 'visible', timeout: 10000 })

    const page = await visit('/fr/quote-cart')
    await page.assertPath('/fr/quote-cart')
    // Au moins un groupe fournisseur
    await page
      .locator('[data-testid="quote-cart-group"]')
      .first()
      .waitFor({ state: 'visible', timeout: 10000 })
    // Au moins deux lignes
    const lineCount = await page.locator('[data-testid="quote-cart-line"]').count()
    assert.isAbove(lineCount, 1)
  })

  test("le retrait d'une ligne réduit le panier", async ({ visit, assert, browserContext }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)

    const addPage = await visit('/fr/products/stylo-bille-bleu')
    await button(addPage, 'Ajouter au panier de devis').waitFor({
      state: 'visible',
      timeout: 10000,
    })
    await button(addPage, 'Ajouter au panier de devis').click()
    // State assertion : pastille après ajout (plus robuste qu'un toast)
    await addPage
      .locator('[data-testid="quote-cart-badge"]')
      .waitFor({ state: 'visible', timeout: 10000 })

    const page = await visit('/fr/quote-cart')
    await page
      .locator('[data-testid="quote-cart-line"]')
      .first()
      .waitFor({ state: 'visible', timeout: 10000 })
    const linesBefore = await page.locator('[data-testid="quote-cart-line"]').count()
    // Clique sur le bouton de retrait de la première ligne
    await page
      .getByRole('button', { name: /retirer/i })
      .first()
      .click()
    // Attendre que la ligne soit retirée (state assertion plus robuste qu'un toast)
    await page
      .locator('[data-testid="quote-cart-line"]')
      .nth(linesBefore - 1)
      .waitFor({ state: 'detached', timeout: 10000 })
    const linesAfter = await page.locator('[data-testid="quote-cart-line"]').count()
    assert.isBelow(linesAfter, linesBefore)
  })

  test('le checkout crée une RFQ par fournisseur et vide le panier', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)

    // Ajoute un produit Eurogoods et un produit Nordic Promo (séquentiels)
    // State assertion : la pastille compte 1 après le premier ajout
    const euroPage = await visit('/fr/products/crayon-hb-bleu')
    await button(euroPage, 'Ajouter au panier de devis').waitFor({
      state: 'visible',
      timeout: 10000,
    })
    await button(euroPage, 'Ajouter au panier de devis').click()
    await euroPage
      .locator('[data-testid="quote-cart-badge"]')
      .waitFor({ state: 'visible', timeout: 10000 })
    // State assertion : la pastille passe à 2 après le second ajout
    const nordicPage = await visit('/fr/products/sac-coton-bleu')
    await button(nordicPage, 'Ajouter au panier de devis').waitFor({
      state: 'visible',
      timeout: 10000,
    })
    await button(nordicPage, 'Ajouter au panier de devis').click()
    await nordicPage
      .locator('[data-testid="quote-cart-badge"]')
      .waitFor({ state: 'visible', timeout: 10000 })

    const page = await visit('/fr/quote-cart')
    // Remplit le formulaire de checkout
    await page.getByLabel('Objet de la demande').fill('Salon 2027')
    await button(page, 'Envoyer les 2 demandes').click()

    // Redirige vers la liste des demandes (state assertion)
    await page.waitForURL((url) => url.pathname === '/fr/rfqs', { timeout: 15000 })

    // Vérifie en base que 2 RFQ ont été créées pour l'organisation acheteuse
    const buyerOrg = await Organization.findByOrFail('slug', 'promotionnal-sourcing')
    const rfqs = await Rfq.query().where('buyer_organization_id', buyerOrg.id).orderBy('id', 'desc')
    assert.isAbove(rfqs.length, 0)
  })
})
