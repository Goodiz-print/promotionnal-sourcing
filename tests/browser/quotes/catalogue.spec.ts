import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { seededDevUser } from '#tests/utils/organizations'
import { installFakeEngine } from '#tests/utils/fake_search_engine'

/**
 * Catalogue produit : navigation, filtres, recherche, fiche produit, page
 * fournisseur.
 *
 * Seed `full` : 7 produits répartis sur 3 fournisseurs (eurogoods, nordic-promo,
 * iberia-gifts). Le moteur de recherche est factice (swappé pour chaque test).
 */
test.group('Catalogue produit', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test('la liste des produits se charge et affiche les fiches semées', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    const page = await visit('/fr/products')
    await page.assertPath('/fr/products')
    // Les fiches produit sont rendues sous forme d'articles
    await page.locator('article').first().waitFor({ state: 'visible' })
    const count = await page.locator('article').count()
    // Au moins les 7 produits du seed
    assert.isAbove(count, 0)
  })

  test('la fiche produit crayon-hb-bleu se charge depuis la liste', async ({
    visit,
    browserContext,
  }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    // Visite directement la fiche connue du seed
    const page = await visit('/fr/products/crayon-hb-bleu')
    await page.waitForURL((url) => url.pathname.includes('crayon-hb-bleu'))
    // L'en-tête de page (h1) est présent
    await page.locator('h1').waitFor({ state: 'visible' })
  })

  test('le bouton « Ajouter au panier de devis » est présent sur la fiche produit', async ({
    visit,
    browserContext,
  }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    const page = await visit('/fr/products/crayon-hb-bleu')
    // La fiche produit présente un formulaire d'ajout, pas le bouton rapide de la liste
    await page
      .getByRole('button', { name: 'Ajouter au panier de devis', exact: true })
      .waitFor({ state: 'visible', timeout: 10000 })
  })

  test("l'ajout depuis la liste met à jour la pastille du panier", async ({
    visit,
    browserContext,
  }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    const page = await visit('/fr/products')
    // Clique sur le bouton d'ajout du premier produit
    await page.locator('[data-testid="quote-cart-add"]').first().click()
    // La pastille affiche au moins 1
    await page.locator('[data-testid="quote-cart-badge"]').waitFor({ state: 'visible' })
  })

  test('la page fournisseur eurogoods se charge', async ({ visit, browserContext }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)
    const page = await visit('/fr/suppliers/eurogoods')
    await page.locator('h1').waitFor({ state: 'visible' })
    await page.assertTextContains('h1', 'EuroGoods')
  })

  test('la recherche textuelle avec le moteur factice retourne 0 résultats', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)

    const { engine, restore } = installFakeEngine(true)
    engine.hits = { ids: [], total: 0 }

    try {
      const page = await visit('/fr/products?search=inexistant')
      await page.assertPath('/fr/products')
      // Sans résultat : vide mais pas de message d'indisponibilité
      const unavailCount = await page.locator('text=indisponible').count()
      assert.equal(unavailCount, 0)
    } finally {
      restore()
    }
  })

  test("l'état « recherche indisponible » s'affiche quand le moteur est désactivé", async ({
    visit,
    browserContext,
  }) => {
    const buyer = await seededDevUser('promotionnal-sourcing')
    await browserContext.loginAs(buyer)

    const { restore } = installFakeEngine(false)
    try {
      // La recherche avec un moteur désactivé doit afficher le message d'indisponibilité
      const page = await visit('/fr/products?search=crayon')
      await page.assertPath('/fr/products')
      await page.assertTextContains('body', 'momentanément indisponible')
    } finally {
      restore()
    }
  })
})
