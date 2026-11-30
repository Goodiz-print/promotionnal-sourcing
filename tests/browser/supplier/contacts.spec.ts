import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button } from '#tests/browser/utils/pages'
import { createSupplierOrg } from '#tests/browser/utils/supplier'
import { SupplierContactFactory } from '#database/factories/supplier_contact_factory'

/**
 * Espace fournisseur — équipe commerciale (#241)
 *
 * Couvre :
 * - ajout d'un contact
 * - modification en place
 * - déplacement (monter / descendre)
 * - suppression via confirmation
 * - modification du réglage « Montrer toute l'équipe »
 */
test.group('Espace fournisseur — Contacts commerciaux', (group) => {
  useBrowserApp(group)

  test('ajoute un contact et le voit dans la liste', async ({ visit, browserContext }) => {
    const { owner } = await createSupplierOrg()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/contacts')
    await page.assertPath('/fr/supplier/contacts')

    // Ouvre le formulaire d'ajout
    await button(page, 'Ajouter un contact').click()

    // Remplit les champs obligatoires (`.first()` car le label peut apparaître
    // plusieurs fois quand des contacts existent déjà dans d'autres tests)
    await page.getByLabel('Nom').first().fill('Marie Dupont')
    await page.getByLabel('E-mail').first().fill('marie.dupont@acme.fr')

    // Le bouton « Ajouter un contact » devient le bouton de soumission du formulaire
    // quand le formulaire d'ajout est ouvert (même clé i18n supplier.contacts.add)
    await button(page, 'Ajouter un contact').click()

    await assertToast(page, 'Contact ajouté.')
    await page.assertTextContains('body', 'Marie Dupont')
  })

  test('modifie un contact existant', async ({ visit, browserContext }) => {
    const { organization, owner } = await createSupplierOrg()
    await SupplierContactFactory.merge({
      organizationId: organization.id,
      name: 'Paul Martin',
    }).create()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/contacts')
    await page.assertTextContains('body', 'Paul Martin')

    // Clique sur le bouton Modifier du premier contact
    await page.getByRole('button', { name: 'Modifier' }).first().click()

    // Modifie le nom
    const nameInput = page.getByLabel('Nom').first()
    await nameInput.clear()
    await nameInput.fill('Paul Marchand')

    await button(page, 'Enregistrer').click()
    await assertToast(page, 'Contact mis à jour.')
    await page.assertTextContains('body', 'Paul Marchand')
  })

  test('déplace un contact (monter / descendre)', async ({ visit, browserContext }) => {
    const { organization, owner } = await createSupplierOrg()
    // Crée deux contacts dans l'ordre A puis B
    await SupplierContactFactory.merge({
      organizationId: organization.id,
      name: 'Contact Alpha',
      position: 1,
    }).create()
    await SupplierContactFactory.merge({
      organizationId: organization.id,
      name: 'Contact Bêta',
      position: 2,
    }).create()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/contacts')

    // Le bouton « Monter » du 2e contact doit exister (il n'est pas désactivé)
    const moveUpButtons = page.getByRole('button', { name: 'Monter' })
    // Le deuxième bouton (contact Bêta) est actif
    await moveUpButtons.nth(1).click()

    // La page se recharge (preserveScroll, only contacts)
    // On vérifie juste qu'aucune erreur ne se produit
    await page.assertPath('/fr/supplier/contacts')
  })

  test('supprime un contact via la boîte de confirmation', async ({ visit, browserContext }) => {
    const { organization, owner } = await createSupplierOrg()
    await SupplierContactFactory.merge({
      organizationId: organization.id,
      name: 'Sophie à supprimer',
    }).create()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/contacts')
    await page.assertTextContains('body', 'Sophie à supprimer')

    // Clique sur Supprimer
    await page.getByRole('button', { name: 'Supprimer' }).first().click()

    // Confirme dans le dialogue
    await page.getByRole('button', { name: 'Supprimer', exact: true }).last().click()

    await assertToast(page, 'Contact supprimé.')
  })

  test("enregistre le réglage « Montrer toute l'équipe »", async ({ visit, browserContext }) => {
    const { owner } = await createSupplierOrg()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/supplier/contacts')

    // Coche la case « Montrer toute l'équipe »
    await page.getByLabel("Montrer toute l'équipe à toutes les agences").check()

    await assertToast(page, 'Réglage enregistré.')
  })
})
