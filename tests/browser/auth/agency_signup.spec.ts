import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { assertToast, button, fillByLabel } from '#tests/browser/utils/pages'

/**
 * Inscription agence (/fr/signup/agency).
 *
 * Le faux vérificateur de TVA répond toujours « valid » (`useBrowserApp` appelle
 * `installFakeVat('valid')`). Selon la logique de `AgencySignupService.reviewReasons()` :
 *  - email au domaine du site → activé immédiatement (flash "active")
 *  - email domaine libre (gmail) → revue manuelle (flash "pending_review")
 */
test.group('Inscription agence', (group) => {
  useBrowserApp(group)

  async function fillRequiredAgencyFields(
    page: Page,
    opts: { email: string; website?: string }
  ): Promise<void> {
    await fillByLabel(page, {
      'Prénom': 'Sophie',
      'Nom': 'Agence',
      'E-mail professionnel': opts.email,
      'Mot de passe': 'password123',
      'Confirmer le mot de passe': 'password123',
      'Raison sociale': 'Agence Test SARL',
      'Numéro de TVA ou SIRET': 'FR12345678901',
    })

    // CountrySelect utilise BaseCombobox (custom dropdown, pas un <select> natif)
    // → ouvrir le dropdown puis cliquer sur l'option via les rôles ARIA
    await page.getByLabel('Pays', { exact: true }).click()
    await page.getByRole('combobox', { name: 'Rechercher un pays…' }).fill('France')
    await page.getByRole('option', { name: 'France', exact: true }).click()
    // Activité utilise BaseSelect (natif) → selectOption fonctionne directement
    await page.getByLabel('Activité', { exact: true }).selectOption('object_communication_agency')

    if (opts.website) {
      await fillByLabel(page, { 'Site web': opts.website })
    }

    await page.getByLabel('Je certifie être un professionnel', { exact: false }).check()
    await page.getByLabel("J'accepte les conditions générales", { exact: false }).check()
  }

  test('devrait activer le compte immédiatement quand le domaine email correspond au site web', async ({
    visit,
  }) => {
    const uid = Date.now()
    const domain = `agence-${uid}.fr`
    const email = `sophie@${domain}`
    const website = `https://${domain}`

    const page = await visit('/fr/signup/agency')
    await fillRequiredAgencyFields(page, { email, website })
    await button(page, 'Créer mon compte agence').click()

    await page.assertPath('/fr/email/verify')
    await assertToast(page, 'Compte créé et activé')
  })

  test('devrait placer le compte en revue manuelle avec un email de domaine gratuit (gmail)', async ({
    visit,
  }) => {
    const uid = Date.now()
    const email = `agence.user.${uid}@gmail.com`
    const website = `https://agence-${uid}.fr`

    const page = await visit('/fr/signup/agency')
    await fillRequiredAgencyFields(page, { email, website })
    await button(page, 'Créer mon compte agence').click()

    await page.assertPath('/fr/email/verify')
    // Flash "pending_review" : "Compte créé. Notre équipe le valide sous 24 h"
    await assertToast(page, 'valide sous 24 h')
  })

  test('devrait afficher des erreurs de validation si les champs obligatoires sont manquants', async ({
    visit,
  }) => {
    const page = await visit('/fr/signup/agency')
    await button(page, 'Créer mon compte agence').click()

    await page.assertPath('/fr/signup/agency')
    // Au moins un message d'erreur doit apparaître
    await page.assertExists(page.locator('[role="alert"], .text-danger').first())
  })
})
