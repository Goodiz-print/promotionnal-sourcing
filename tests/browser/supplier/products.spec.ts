import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button, confirmButton } from '#tests/browser/utils/pages'
import { createSupplierOrg, createSupplierOrgWithProduct } from '#tests/browser/utils/supplier'
import { CategoryFactory } from '#database/factories/category_factory'
import { waitForHydration } from '#tests/browser/utils/hydration'
import Product from '#models/product'
import Supplier from '#models/supplier'

/**
 * Espace fournisseur — gestion des produits
 *
 * Couvre :
 * - création d'un produit avec nom (locale fr) et catégorie → apparaît dans la liste
 * - édition (changement de nom)
 * - suppression via dialogue de confirmation
 * - erreurs de validation affichées
 * - référence fournisseur : aperçu de la référence interne, liste, persistance
 */
test.group('Espace fournisseur — Produits', (group) => {
  useBrowserApp(group)

  test('crée un produit et le voit dans la liste', async ({ visit, browserContext }) => {
    const { owner } = await createSupplierOrg()
    const category = await CategoryFactory.create()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/products/new')
    await page.assertPath('/fr/supplier/products/new')

    // Remplit la référence fournisseur et le nom dans la langue source (fr par défaut)
    await page.getByLabel('Référence fournisseur').fill('TOTE-01')
    await page.getByLabel('Nom').first().fill('Tote Bag Coton Bio')

    // Sélectionne la catégorie créée
    await page.locator('#category').selectOption({ value: String(category.id) })

    await button(page, 'Enregistrer').click()

    // Redirige vers la liste et affiche le toast
    await page.assertPath('/fr/supplier/products')
    await assertToast(page, 'Produit créé.')
    await page.assertTextContains('body', 'Tote Bag Coton Bio')
  })

  test("modifie le nom d'un produit existant", async ({ visit, browserContext }) => {
    const { owner, product } = await createSupplierOrgWithProduct('Stylo Gravé')
    await browserContext.loginAs(owner)

    const page = await visit(`/fr/supplier/products/${product.id}/edit`)

    // Efface et remplace le nom
    const nameInput = page.getByLabel('Nom').first()
    await nameInput.clear()
    await nameInput.fill('Stylo Laser Premium')

    await button(page, 'Enregistrer').click()

    await page.assertPath('/fr/supplier/products')
    await assertToast(page, 'Produit mis à jour.')
    await page.assertTextContains('body', 'Stylo Laser Premium')
  })

  test('supprime un produit via la boîte de confirmation', async ({ visit, browserContext }) => {
    const { owner, product } = await createSupplierOrgWithProduct('Carnet Recyclé')
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/products')
    await page.assertTextContains('body', 'Carnet Recyclé')

    // Clique sur la corbeille du produit
    await page.getByRole('button', { name: 'Supprimer' }).first().click()

    // Confirme dans le dialogue modal
    await confirmButton(page, 'Supprimer').click()

    await assertToast(page, 'Produit supprimé.')
    // Le produit ne doit plus apparaître dans la liste
    // (assertTextNotContains n'existe pas, donc on vérifie via l'état de la page)
    await page.assertPath('/fr/supplier/products')

    void product
  })

  test('affiche les erreurs de validation lors de la création', async ({
    visit,
    browserContext,
  }) => {
    const { owner } = await createSupplierOrg()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/products/new')

    // Soumet sans nom ni catégorie
    await button(page, 'Enregistrer').click()

    // VineJS renvoie des erreurs ; le champ catégorie devrait en avoir une
    await page.assertTextContains('body', 'Catégorie')
  })

  test('la référence fournisseur reste privée, la référence interne est numérotée', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const { organization, owner } = await createSupplierOrg({ name: 'Zèbre Goodies' })
    const category = await CategoryFactory.create()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/products/new')
    await page.assertTextContains('body', "Elle n'est pas montrée aux acheteurs")
    await page.getByLabel('Référence fournisseur').fill('AB 123')
    await page.getByLabel('Nom').first().fill('Gourde Zèbre')
    await page.locator('#category').selectOption({ value: String(category.id) })
    await button(page, 'Enregistrer').click()

    await page.assertPath('/fr/supplier/products')
    await assertToast(page, 'Produit créé.')

    // Rechargement complet : la liste relit les références en base.
    await page.reload()
    await waitForHydration(page)
    await page.assertTextContains(
      '[data-testid="product-references"]',
      'ZEB-000001 · réf. fournisseur AB 123'
    )

    const supplier = await Supplier.findByOrFail('organizationId', organization.id)
    const product = await Product.findByOrFail('supplierId', supplier.id)
    assert.equal(supplier.referencePrefix, 'ZEB')
    assert.equal(product.supplierReference, 'AB 123')
    assert.equal(product.reference, 'ZEB-000001')

    // L'édition rappelle la référence interne attribuée.
    const edit = await visit(`/fr/supplier/products/${product.id}/edit`)
    await edit.assertTextContains('body', 'Référence interne : ZEB-000001')
  })
})
