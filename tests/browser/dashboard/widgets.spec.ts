import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { UserFactory } from '#database/factories/user_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import UserDashboardPreference from '#models/user_dashboard_preference'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { createMember } from '#tests/utils/organizations'

/**
 * Widgets personnalisables des tableaux de bord (back-office et organisation) :
 * - KPI masqués par défaut sur l'accueil admin ;
 * - « Personnaliser » : afficher / masquer, monter / descendre, enregistrer ;
 * - la disposition survit à un rechargement complet de la page.
 */

/** Ouvre le panneau « Personnaliser » du tableau de bord. */
async function openCustomizer(page: Page) {
  await page.getByTestId('dashboard-customize').click()
  return page.getByTestId('dashboard-customizer')
}

/** Enregistre et attend la fermeture du panneau (succès de l'envoi). */
async function saveCustomizer(page: Page): Promise<void> {
  const customizer = page.getByTestId('dashboard-customizer')
  await customizer.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await customizer.waitFor({ state: 'detached' })
}

/** Ordonnée du haut d'un bloc : sert à comparer l'ordre d'affichage. */
async function topOf(page: Page, testId: string): Promise<number> {
  const box = await page.getByTestId(testId).first().boundingBox()
  if (!box) throw new Error(`Bloc « ${testId} » non affiché`)
  return box.y
}

/** Rechargement complet (pas une visite Inertia) : relit la disposition en base. */
async function reload(page: Page): Promise<void> {
  await page.reload()
  await waitForHydration(page)
}

test.group('Tableau de bord — widgets personnalisables (back-office)', (group) => {
  useBrowserApp(group, { seed: 'roles' })

  test('affiche les KPI, les place en tête et garde ce réglage après rechargement', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    await browserContext.loginAs(admin)

    const page = await visit('/fr/admin')
    await page.getByTestId('counter-organizations').waitFor()
    assert.equal(await page.getByTestId('kpi-agencyReviews').count(), 0)

    const customizer = await openCustomizer(page)
    await customizer.getByLabel('Indicateurs KPI', { exact: true }).check()
    // KPI en dernier par défaut : trois montées les placent en tête.
    await customizer.getByTestId('widget-up-kpis').click()
    await customizer.getByTestId('widget-up-kpis').click()
    await customizer.getByTestId('widget-up-kpis').click()
    assert.isTrue(await customizer.getByTestId('widget-up-kpis').isDisabled())
    await saveCustomizer(page)

    await page.getByTestId('kpi-agencyReviews').waitFor()
    assert.isBelow(
      await topOf(page, 'kpi-agencyReviews'),
      await topOf(page, 'counter-organizations')
    )

    await reload(page)
    await page.getByTestId('kpi-agencyReviews').waitFor()
    assert.isBelow(
      await topOf(page, 'kpi-agencyReviews'),
      await topOf(page, 'counter-organizations')
    )

    const preference = await UserDashboardPreference.query()
      .select('widgets')
      .where('userId', admin.id)
      .where('dashboard', 'admin')
      .firstOrFail()
    assert.deepEqual(preference.widgets[0], { key: 'kpis', visible: true })
  })

  test('« Annuler » ferme le panneau sans rien enregistrer', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    await browserContext.loginAs(admin)

    const page = await visit('/fr/admin')
    const customizer = await openCustomizer(page)
    await customizer.getByLabel('Indicateurs KPI', { exact: true }).check()
    await customizer.getByRole('button', { name: 'Annuler', exact: true }).click()
    await customizer.waitFor({ state: 'detached' })

    assert.equal(await page.getByTestId('kpi-agencyReviews').count(), 0)
    const saved = await UserDashboardPreference.query().where('userId', admin.id).first()
    assert.isNull(saved)
  })
})

test.group('Tableau de bord — widgets personnalisables (organisation)', (group) => {
  useBrowserApp(group, { seed: 'roles' })

  test('réordonne puis masque un bloc, et retrouve la disposition après rechargement', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const organization = await OrganizationFactory.apply('both').create()
    const owner = await createMember(organization, 'owner')
    await browserContext.loginAs(owner)

    const page = await visit('/fr/dashboard')
    await page.getByTestId('supplier-summary').waitFor()
    assert.isBelow(await topOf(page, 'buyer-summary'), await topOf(page, 'supplier-summary'))

    // Activité fournisseur en premier.
    let customizer = await openCustomizer(page)
    await customizer.getByTestId('widget-up-supplierSummary').click()
    await saveCustomizer(page)
    assert.isBelow(await topOf(page, 'supplier-summary'), await topOf(page, 'buyer-summary'))

    // Puis masque les demandes de devis.
    customizer = await openCustomizer(page)
    await customizer.getByLabel('Mes demandes de devis', { exact: true }).uncheck()
    await saveCustomizer(page)
    assert.equal(await page.getByTestId('buyer-summary').count(), 0)

    await reload(page)
    await page.getByTestId('supplier-summary').waitFor()
    assert.equal(await page.getByTestId('buyer-summary').count(), 0)
  })

  test('tous les blocs masqués : état vide qui renvoie vers « Personnaliser »', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const organization = await OrganizationFactory.apply('both').create()
    const owner = await createMember(organization, 'owner')
    await browserContext.loginAs(owner)

    const page = await visit('/fr/dashboard')
    const customizer = await openCustomizer(page)
    await customizer.getByLabel('Mes demandes de devis', { exact: true }).uncheck()
    await customizer.getByLabel('Activité fournisseur', { exact: true }).uncheck()
    await saveCustomizer(page)

    await page.getByTestId('dashboard-empty').waitFor()
    assert.equal(await page.getByTestId('buyer-summary').count(), 0)
    assert.equal(await page.getByTestId('supplier-summary').count(), 0)
  })
})
