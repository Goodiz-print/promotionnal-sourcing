import { test } from '@japa/runner'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button, fillByLabel } from '#tests/browser/utils/pages'
import { lastMailLink } from '#tests/browser/utils/mail_links'
import OrganizationInvitationNotification from '#mails/organization_invitation_notification'
import EmailVerificationNotification from '#mails/email_verification_notification'
import { OrganizationInvitationFactory } from '#database/factories/organization_invitation_factory'
import { createOrganizationWithOwner, createMember } from '#tests/utils/organizations'
import { signedUrlFor } from '@adonisjs/core/services/url_builder'

test.group('Invitations de membres', (group) => {
  const app = useBrowserApp(group)

  test("devrait permettre à l'owner d'inviter un membre et l'invité d'accepter", async ({
    visit,
    browserContext,
  }) => {
    const { organization, owner } = await createOrganizationWithOwner()
    const inviteeEmail = `invitee.${Date.now()}@example.com`

    // L'owner se connecte et va sur la page membres
    await browserContext.loginAs(owner)
    const membersPage = await visit('/fr/organization/members')
    await membersPage.assertPath('/fr/organization/members')

    // Inviter par email
    await fillByLabel(membersPage, { Email: inviteeEmail })
    await button(membersPage, "Envoyer l'invitation").click()

    await assertToast(membersPage, 'Invitation envoyée')

    // Récupérer le lien d'invitation dans le mail
    const invitationPath = lastMailLink(
      app,
      OrganizationInvitationNotification,
      '/fr/organization/invitations/'
    )

    // Fermer la page de l'owner : restée ouverte, elle se recharge à la
    // notification temps réel « membre rejoint » avec les cookies de l'invité,
    // et cette requête parasite (403) consomme le flash de succès de l'acceptation.
    await membersPage.close()

    // Effacer les cookies pour déconnecter l'owner : la route /signup est
    // protégée par `middleware.guest()` et redirige les utilisateurs connectés.
    await browserContext.clearCookies()

    // L'invité crée son compte
    const signupPage = await visit(`/fr/signup?email=${encodeURIComponent(inviteeEmail)}`)
    await fillByLabel(signupPage, {
      'Prénom': 'Invité',
      'Nom': 'Test',
      'E-mail': inviteeEmail,
      'Mot de passe': 'password123',
      'Confirmer le mot de passe': 'password123',
    })
    await button(signupPage, 'Créer mon compte').click()
    await signupPage.assertPath('/fr/email/verify')

    // Vérifier l'email
    const verifyPath = lastMailLink(app, EmailVerificationNotification, '/fr/email/verify/')
    const verifiedPage = await visit(verifyPath)
    await verifiedPage.assertPath('/fr/onboarding')

    // Visiter le lien d'invitation (l'utilisateur est maintenant connecté)
    const acceptPage = await visit(invitationPath)
    await acceptPage.assertTextContains('body', organization.name)

    // Accepter l'invitation
    await button(acceptPage, "Accepter l'invitation").click()

    // Redirigé vers la page d'accueil avec toast de succès
    await assertToast(acceptPage, `rejoint ${organization.name}`)
  })

  test('devrait afficher les options connexion/inscription pour un visiteur non connecté', async ({
    visit,
  }) => {
    const { organization } = await createOrganizationWithOwner()
    const invitation = await OrganizationInvitationFactory.merge({
      organizationId: organization.id,
      email: 'new.user@example.com',
    }).create()

    const invitationPath = signedUrlFor(
      'organization.invitations.show',
      { locale: 'fr', id: invitation.id },
      { expiresIn: '7d', purpose: 'organization-invitation' }
    )

    const page = await visit(invitationPath)
    await page.assertTextContains('body', organization.name)

    // Sans utilisateur connecté : boutons "Se connecter" et "Créer un compte"
    await page.assertExists(page.getByRole('link', { name: 'Se connecter' }))
    await page.assertExists(page.getByRole('link', { name: 'Créer un compte' }))
  })

  test("devrait refuser l'acceptation si l'email de l'utilisateur connecté ne correspond pas", async ({
    visit,
    browserContext,
  }) => {
    const { organization } = await createOrganizationWithOwner()
    const otherMember = await createMember(organization, 'member')

    // Invitation pour un autre email
    const invitation = await OrganizationInvitationFactory.merge({
      organizationId: organization.id,
      email: 'quelquautre@example.com',
    }).create()

    const invitationPath = signedUrlFor(
      'organization.invitations.show',
      { locale: 'fr', id: invitation.id },
      { expiresIn: '7d', purpose: 'organization-invitation' }
    )

    // Se connecter avec un compte qui n'est pas l'invité
    await browserContext.loginAs(otherMember)
    const page = await visit(invitationPath)

    // Affiche un message d'erreur de compte incorrect (pas le bouton accepter)
    await page.assertTextContains('body', 'connecté')
    await page.assertExists(
      page.getByRole('link', { name: 'Se connecter avec la bonne adresse', exact: false })
    )
  })

  test("devrait afficher la page d'invitation invalide pour une invitation expirée", async ({
    visit,
  }) => {
    const { organization } = await createOrganizationWithOwner()
    const expiredInvitation = await OrganizationInvitationFactory.apply('expired')
      .merge({ organizationId: organization.id, email: 'expired@example.com' })
      .create()

    const invitationPath = signedUrlFor(
      'organization.invitations.show',
      { locale: 'fr', id: expiredInvitation.id },
      { expiresIn: '7d', purpose: 'organization-invitation' }
    )

    const page = await visit(invitationPath)
    await page.assertTextContains('body', 'invalide')
  })
})
