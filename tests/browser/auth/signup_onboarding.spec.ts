import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button, fillByLabel } from '#tests/browser/utils/pages'
import { lastMailLink } from '#tests/browser/utils/mail_links'
import EmailVerificationNotification from '#mails/email_verification_notification'
import { UserFactory } from '#database/factories/user_factory'

test.group('Inscription & onboarding', (group) => {
  const app = useBrowserApp(group)

  test("devrait afficher les erreurs de validation sur le formulaire d'inscription", async ({
    visit,
  }) => {
    const page = await visit('/fr/signup')

    // Soumettre sans remplir = erreurs requises
    await button(page, 'Créer mon compte').click()

    await page.assertPath('/fr/signup')
    // VineJS renvoie des erreurs de validation — au moins une doit apparaître
    await page.assertExists(page.locator('[role="alert"], .text-danger').first())
  })

  test("devrait refuser un email déjà utilisé à l'inscription", async ({ visit }) => {
    const existing = await UserFactory.create()
    const page = await visit('/fr/signup')

    await fillByLabel(page, {
      'Prénom': 'Marie',
      'Nom': 'Durand',
      'E-mail': existing.email,
      'Mot de passe': 'secret12345',
      'Confirmer le mot de passe': 'secret12345',
    })
    await button(page, 'Créer mon compte').click()

    await page.assertPath('/fr/signup')
    // VineJS renvoie "Cette valeur de email est déjà utilisée" pour .unique()
    await page.assertTextContains('body', 'déjà utilisée')
  })

  test("devrait refuser un mot de passe trop court à l'inscription", async ({ visit }) => {
    const page = await visit('/fr/signup')

    await fillByLabel(page, {
      'Prénom': 'Jean',
      'Nom': 'Martin',
      'E-mail': 'jean.martin@example.com',
      'Mot de passe': 'court',
      'Confirmer le mot de passe': 'court',
    })
    await button(page, 'Créer mon compte').click()

    await page.assertPath('/fr/signup')
    await page.assertExists(page.locator('[role="alert"]').first())
  })

  test("devrait créer un compte acheteur via l'onboarding et atterrir sur le tableau de bord", async ({
    visit,
  }) => {
    const email = `buyer.${Date.now()}@example.com`
    const page = await visit('/fr/signup')

    await fillByLabel(page, {
      'Prénom': 'Alice',
      'Nom': 'Acheteur',
      'E-mail': email,
      'Mot de passe': 'password123',
      'Confirmer le mot de passe': 'password123',
    })
    await button(page, 'Créer mon compte').click()

    // Redirigé vers l'écran de vérification d'email
    await page.assertPath('/fr/email/verify')

    // Suivre le lien du mail de vérification
    const verifyPath = lastMailLink(app, EmailVerificationNotification, '/fr/email/verify/')
    const verifiedPage = await visit(verifyPath)

    // Redirigé vers l'onboarding (email vérifié, pas encore d'organisation)
    await verifiedPage.assertPath('/fr/onboarding')

    // Créer une organisation acheteur (input[value="buyer"] évite l'ambiguïté
    // de getByLabel sur un radiogroup dont le texte wrap option+description)
    await fillByLabel(verifiedPage, { 'Nom de votre organisation': 'Agence Test Acheteur' })
    await verifiedPage.locator('input[value="buyer"]').check()
    await button(verifiedPage, 'Créer mon organisation').click()

    // Atterrit sur le tableau de bord
    await verifiedPage.assertPath('/fr/dashboard')
    await verifiedPage.assertExists(verifiedPage.locator('[data-testid="buyer-summary"]'))
  })

  test("devrait créer un compte fournisseur via l'onboarding et atterrir sur le tableau de bord fournisseur", async ({
    visit,
  }) => {
    const email = `supplier.${Date.now()}@example.com`
    const page = await visit('/fr/signup')

    await fillByLabel(page, {
      'Prénom': 'Bob',
      'Nom': 'Fournisseur',
      'E-mail': email,
      'Mot de passe': 'password123',
      'Confirmer le mot de passe': 'password123',
    })
    await button(page, 'Créer mon compte').click()

    await page.assertPath('/fr/email/verify')

    const verifyPath = lastMailLink(app, EmailVerificationNotification, '/fr/email/verify/')
    const verifiedPage = await visit(verifyPath)

    await verifiedPage.assertPath('/fr/onboarding')

    await fillByLabel(verifiedPage, { 'Nom de votre organisation': 'Fournisseur Test' })
    await verifiedPage.locator('input[value="supplier"]').check()
    await button(verifiedPage, 'Créer mon organisation').click()

    await verifiedPage.assertPath('/fr/dashboard')
    await verifiedPage.assertExists(verifiedPage.locator('[data-testid="supplier-summary"]'))
  })

  test("devrait afficher un toast de succès après l'onboarding", async ({ visit }) => {
    const email = `onboarding.toast.${Date.now()}@example.com`
    const page = await visit('/fr/signup')

    await fillByLabel(page, {
      'Prénom': 'Claire',
      'Nom': 'Toast',
      'E-mail': email,
      'Mot de passe': 'password123',
      'Confirmer le mot de passe': 'password123',
    })
    await button(page, 'Créer mon compte').click()
    await page.assertPath('/fr/email/verify')

    const verifyPath = lastMailLink(app, EmailVerificationNotification, '/fr/email/verify/')
    const verifiedPage = await visit(verifyPath)
    await verifiedPage.assertPath('/fr/onboarding')

    await fillByLabel(verifiedPage, { 'Nom de votre organisation': 'Mon Orga Toast' })
    await verifiedPage.locator('input[value="buyer"]').check()
    await button(verifiedPage, 'Créer mon organisation').click()

    // Attendre la navigation vers le tableau de bord avant de vérifier le toast
    // (la navigation layout auth→default entraîne un remontage du Toaster)
    await verifiedPage.assertPath('/fr/dashboard')
    await assertToast(verifiedPage, 'Organisation créée')
  })
})
