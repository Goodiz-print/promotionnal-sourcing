import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button, fillByLabel } from '#tests/browser/utils/pages'
import { lastMailLink } from '#tests/browser/utils/mail_links'
import PasswordResetNotification from '#mails/password_reset_notification'
import { UserFactory, TEST_PASSWORD } from '#database/factories/user_factory'
import { createOrganizationWithOwner } from '#tests/utils/organizations'

test.group('Réinitialisation du mot de passe', (group) => {
  const app = useBrowserApp(group)

  test('devrait envoyer le mail de réinitialisation et afficher le toast de confirmation', async ({
    visit,
  }) => {
    const { owner } = await createOrganizationWithOwner()
    const page = await visit('/fr/password/forgot')

    await fillByLabel(page, { 'E-mail': owner.email })
    await button(page, 'Envoyer le lien').click()

    await assertToast(page, "e-mail de réinitialisation vient d'être envoyé")
  })

  test('devrait permettre de choisir un nouveau mot de passe via le lien du mail', async ({
    visit,
  }) => {
    const { owner } = await createOrganizationWithOwner()

    // Demander la réinitialisation
    const forgotPage = await visit('/fr/password/forgot')
    await fillByLabel(forgotPage, { 'E-mail': owner.email })
    await button(forgotPage, 'Envoyer le lien').click()
    // Attendre la réponse Inertia (XHR asynchrone) avant de lire le mailer
    await assertToast(forgotPage, "e-mail de réinitialisation vient d'être envoyé")

    // Suivre le lien du mail de réinitialisation
    const resetPath = lastMailLink(app, PasswordResetNotification, '/fr/password/reset/')
    const resetPage = await visit(resetPath)

    await resetPage.assertTextContains('body', 'Nouveau mot de passe')

    const newPassword = 'newpassword456'
    await fillByLabel(resetPage, {
      'Mot de passe': newPassword,
      'Confirmer le mot de passe': newPassword,
    })
    await button(resetPage, 'Enregistrer le mot de passe').click()

    // Redirigé vers la page de connexion avec toast de succès
    await resetPage.assertPath('/fr/login')
    await assertToast(resetPage, 'mot de passe a été modifié')
  })

  test("devrait se connecter avec le nouveau mot de passe et refuser l'ancien", async ({
    visit,
    browserContext,
  }) => {
    const user = await UserFactory.create()

    const forgotPage = await visit('/fr/password/forgot')
    await fillByLabel(forgotPage, { 'E-mail': user.email })
    await button(forgotPage, 'Envoyer le lien').click()
    await assertToast(forgotPage, "e-mail de réinitialisation vient d'être envoyé")

    const resetPath = lastMailLink(app, PasswordResetNotification, '/fr/password/reset/')
    const resetPage = await visit(resetPath)

    const newPassword = 'mynewpass789'
    await fillByLabel(resetPage, {
      'Mot de passe': newPassword,
      'Confirmer le mot de passe': newPassword,
    })
    await button(resetPage, 'Enregistrer le mot de passe').click()
    await resetPage.assertPath('/fr/login')

    // Se connecter avec le nouveau mot de passe → succès (redirige vers onboarding,
    // l'utilisateur n'a pas d'organisation)
    await fillByLabel(resetPage, {
      'E-mail': user.email,
      'Mot de passe': newPassword,
    })
    await button(resetPage, 'Se connecter').click()
    await resetPage.assertPath('/fr/onboarding')

    // Vérifier que l'ancien mot de passe est rejeté.
    // L'utilisateur sans organisation atterrit sur /fr/onboarding qui utilise
    // le layout auth (sans topbar ni bouton Déconnexion) ; on efface les
    // cookies pour simuler une déconnexion, puis on retente avec l'ancien
    // mot de passe.
    await browserContext.clearCookies()
    const loginPageForOldPassword = await visit('/fr/login')

    await fillByLabel(loginPageForOldPassword, {
      'E-mail': user.email,
      'Mot de passe': TEST_PASSWORD,
    })
    await button(loginPageForOldPassword, 'Se connecter').click()

    await loginPageForOldPassword.assertPath('/fr/login')
    await loginPageForOldPassword.assertTextContains('body', 'Identifiants invalides')
  })

  test('devrait rejeter un lien de réinitialisation déjà utilisé', async ({ visit }) => {
    const { owner } = await createOrganizationWithOwner()

    const forgotPage = await visit('/fr/password/forgot')
    await fillByLabel(forgotPage, { 'E-mail': owner.email })
    await button(forgotPage, 'Envoyer le lien').click()
    await assertToast(forgotPage, "e-mail de réinitialisation vient d'être envoyé")

    const resetPath = lastMailLink(app, PasswordResetNotification, '/fr/password/reset/')

    // Premier usage : changer le mot de passe
    const resetPage = await visit(resetPath)
    const newPassword = 'firstnewpass'
    await fillByLabel(resetPage, {
      'Mot de passe': newPassword,
      'Confirmer le mot de passe': newPassword,
    })
    await button(resetPage, 'Enregistrer le mot de passe').click()
    await resetPage.assertPath('/fr/login')

    // Deuxième usage du même lien : rejeté (empreinte du mot de passe ne correspond plus)
    const reuseAttemptPage = await visit(resetPath)
    // `PasswordResetController.edit` appelle `invalidLink` qui flash une erreur
    // et redirige vers /fr/password/forgot
    await reuseAttemptPage.assertPath('/fr/password/forgot')
    await assertToast(reuseAttemptPage, 'invalide')
  })
})
