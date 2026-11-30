import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button, fillByLabel } from '#tests/browser/utils/pages'
import { UserFactory, TEST_PASSWORD } from '#database/factories/user_factory'
import { createOrganizationWithOwner } from '#tests/utils/organizations'

test.group('Connexion et déconnexion', (group) => {
  useBrowserApp(group)

  test('devrait connecter un utilisateur et le rediriger vers le tableau de bord', async ({
    visit,
  }) => {
    const { owner } = await createOrganizationWithOwner()
    const page = await visit('/fr/login')

    await fillByLabel(page, {
      'E-mail': owner.email,
      'Mot de passe': TEST_PASSWORD,
    })
    await button(page, 'Se connecter').click()

    await page.assertPath('/fr/dashboard')
  })

  test('devrait honorer le paramètre ?redirect= après la connexion', async ({ visit }) => {
    const { owner } = await createOrganizationWithOwner()
    const page = await visit('/fr/login?redirect=/fr/organization/members')

    await fillByLabel(page, {
      'E-mail': owner.email,
      'Mot de passe': TEST_PASSWORD,
    })
    await button(page, 'Se connecter').click()

    await page.assertPath('/fr/organization/members')
  })

  test("devrait rediriger vers l'onboarding si l'utilisateur n'a pas d'organisation", async ({
    visit,
  }) => {
    const user = await UserFactory.create()
    const page = await visit('/fr/login')

    await fillByLabel(page, {
      'E-mail': user.email,
      'Mot de passe': TEST_PASSWORD,
    })
    await button(page, 'Se connecter').click()

    await page.assertPath('/fr/onboarding')
  })

  test("devrait refuser la connexion d'un compte suspendu", async ({ visit }) => {
    const { owner } = await createOrganizationWithOwner()
    await owner.merge({ suspendedAt: DateTime.now() }).save()

    const page = await visit('/fr/login')
    await fillByLabel(page, {
      'E-mail': owner.email,
      'Mot de passe': TEST_PASSWORD,
    })
    await button(page, 'Se connecter').click()

    await page.assertPath('/fr/login')
    // Le message de suspension est affiché en toast via flash('error')
    await assertToast(page, 'suspendu')
  })

  test('devrait déconnecter depuis le menu utilisateur et ne plus pouvoir accéder au tableau de bord', async ({
    visit,
    browserContext,
  }) => {
    const { owner } = await createOrganizationWithOwner()
    await browserContext.loginAs(owner)

    const page = await visit('/fr/dashboard')
    await page.assertPath('/fr/dashboard')

    // Ouvrir le menu utilisateur (bouton aria-label "Menu utilisateur")
    await page.getByRole('button', { name: 'Menu utilisateur' }).click()

    // Cliquer sur le bouton de déconnexion dans le menu
    await page.getByRole('button', { name: 'Déconnexion' }).click()

    // Redirigé vers la page de connexion
    await page.assertPath('/fr/login')

    // Le tableau de bord n'est plus accessible (redirige vers login)
    const protectedPage = await visit('/fr/dashboard')
    await protectedPage.assertUrlContains('/fr/login')
  })
})
