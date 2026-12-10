import { test } from '@japa/runner'
import { UserFactory } from '#database/factories/user_factory'
import { OrganizationFactory } from '#database/factories/organization_factory'
import { RfqFactory } from '#database/factories/rfq_factory'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { createMember } from '#tests/utils/organizations'

/**
 * Props différées des tableaux de bord (`inertia.defer`, #348) : la page s'affiche avec un
 * squelette, puis le bloc arrive par une requête de rechargement partiel (en-tête
 * `X-Inertia-Partial-Data`). On retient cette requête le temps d'observer l'état de chargement.
 */

/** Retient les rechargements partiels de `url` jusqu'à l'appel de la fonction renvoyée. */
async function holdDeferredRequests(
  context: import('playwright').BrowserContext,
  urlPart: string
): Promise<() => void> {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await context.route(`**${urlPart}**`, async (route) => {
    const isPartial = 'x-inertia-partial-data' in route.request().headers()
    if (isPartial) await gate
    await route.continue()
  })
  return release
}

test.group('Tableau de bord — blocs différés (organisation)', (group) => {
  useBrowserApp(group, { seed: 'roles' })

  test('affiche un squelette puis la synthèse, qui survit à un rechargement complet', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const organization = await OrganizationFactory.apply('both').create()
    const owner = await createMember(organization, 'owner')
    await RfqFactory.apply('published').merge({ buyerOrganizationId: organization.id }).create()
    await browserContext.loginAs(owner)
    const release = await holdDeferredRequests(browserContext, '/dashboard')

    const page = await visit('/fr/dashboard')
    await page.getByTestId('deferred-loading').first().waitFor()
    assert.equal(await page.getByTestId('buyer-summary').count(), 0)

    release()
    await page.getByTestId('buyer-summary').waitFor()
    assert.equal(await page.getByTestId('deferred-loading').count(), 0)

    await page.reload()
    await waitForHydration(page)
    await page.getByTestId('buyer-summary').waitFor()
  })
})

test.group('Tableau de bord — blocs différés (back-office)', (group) => {
  useBrowserApp(group, { seed: 'roles' })

  test('les compteurs arrivent après le premier affichage', async ({
    visit,
    assert,
    browserContext,
  }) => {
    const admin = await UserFactory.apply('platformAdmin').create()
    await browserContext.loginAs(admin)
    const release = await holdDeferredRequests(browserContext, '/admin')

    const page = await visit('/fr/admin')
    await page.getByTestId('deferred-loading').first().waitFor()
    assert.equal(await page.getByTestId('counter-organizations').count(), 0)

    release()
    await page.getByTestId('counter-organizations').waitFor()
  })
})
