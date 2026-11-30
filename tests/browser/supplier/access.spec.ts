import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { createSupplierOrg } from '#tests/browser/utils/supplier'
import { createMember, createOrganizationWithOwner } from '#tests/utils/organizations'

/**
 * Espace fournisseur — contrôle d'accès
 *
 * Couvre :
 * - un `member` d'une org fournisseur ne peut pas accéder à products / ads / subscription
 * - un `manager` peut voir les consultations (canViewSupplierInsights)
 * - un utilisateur d'une org acheteuse est refusé sur /fr/supplier/*
 *
 * Stratégie d'assertion : on vérifie que l'UI protégée n'est PAS affichée,
 * que ce soit via redirection ou via page d'erreur (403).
 */
test.group("Espace fournisseur — Contrôle d'accès", (group) => {
  useBrowserApp(group)

  test('un member ne peut pas accéder à la gestion des produits', async ({
    visit,
    browserContext,
  }) => {
    const { organization } = await createSupplierOrg()
    const member = await createMember(organization, 'member')
    await browserContext.loginAs(member)

    const page = await visit('/fr/supplier/products')

    // Si la page redirige → on n'est plus sur /fr/supplier/products.
    // Si la page affiche une erreur → le bouton « Nouveau produit » n'est pas là.
    // Dans les deux cas ce count doit être 0.
    await page.assertElementsCount('[data-testid="new-product-btn"]', 0)
  })

  test('un member ne peut pas accéder aux campagnes publicitaires', async ({
    visit,
    browserContext,
  }) => {
    const { organization } = await createSupplierOrg()
    const member = await createMember(organization, 'member')
    await browserContext.loginAs(member)

    const page = await visit('/fr/supplier/ads')

    // Le bouton « Lancer la campagne » appartient uniquement à l'UI ads d'owner/admin.
    await page.assertElementsCount('[data-testid="new-campaign-btn"]', 0)
  })

  test('un member ne peut pas accéder à la page abonnement', async ({ visit, browserContext }) => {
    const { organization } = await createSupplierOrg()
    const member = await createMember(organization, 'member')
    await browserContext.loginAs(member)

    const page = await visit('/fr/supplier/subscription')
    // Le middleware redirige les members vers le dashboard.
    await page.assertPath('/fr/dashboard')
  })

  test('un manager peut accéder aux consultations', async ({ visit, browserContext }) => {
    const { organization } = await createSupplierOrg()
    const manager = await createMember(organization, 'manager')
    await browserContext.loginAs(manager)

    const page = await visit('/fr/supplier/insights')
    // Le manager a le droit canViewSupplierInsights → page se charge.
    await page.assertPath('/fr/supplier/insights')
    await page.assertTextContains('body', 'Consultations')
  })

  test("un utilisateur d'une org acheteuse est refusé sur l'espace fournisseur", async ({
    visit,
    browserContext,
  }) => {
    // createOrganizationWithOwner crée une org de type `buyer` par défaut.
    const { owner: buyerOwner } = await createOrganizationWithOwner()
    await browserContext.loginAs(buyerOwner)

    const page = await visit('/fr/supplier/products')
    // L'org acheteuse n'a pas le type supplier → pas d'UI produits fournisseur.
    await page.assertElementsCount('[data-testid="new-product-btn"]', 0)
  })
})
