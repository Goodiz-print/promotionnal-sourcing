import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import { UserFactory } from '#database/factories/user_factory'
import Attribute from '#models/attribute'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'
import { assertToast } from '#tests/browser/utils/pages'
import { createNamedAttribute, createValues, valueOrder } from '#tests/utils/attributes'

/**
 * Réglages des filtres du catalogue dans le back-office (ADR 0009, incrément 7) :
 * liste multiple, mode ET / OU et axe de déclinaison d'un attribut, ordre de ses
 * valeurs, « affiché par défaut » d'un lien catégorie-attribut. Chaque parcours
 * vérifie l'écran, puis la persistance après rechargement et en base.
 */
const multiple = (page: Page) => page.getByLabel('Liste multiple')
const filterMode = (page: Page) => page.getByLabel('Mode de filtre')
const variantAxis = (page: Page) => page.getByLabel('Axe de déclinaison')

/** Bouton d'enregistrement du formulaire de l'attribut (chaque valeur a le sien). */
const saveAttribute = (page: Page) =>
  page
    .locator('form')
    .filter({ has: page.locator('#isMultiple') })
    .getByRole('button', { name: 'Enregistrer' })

/** Slugs des valeurs dans l'ordre affiché. */
const shownOrder = (page: Page) => page.getByTestId('attribute-value-slug').allInnerTexts()

/**
 * Attend que les valeurs soient affichées dans l'ordre `expected`. Évalué dans
 * le navigateur (chaîne : le tsconfig serveur n'a pas la lib DOM).
 */
async function waitForOrder(page: Page, expected: string[]): Promise<void> {
  const shown =
    'Array.from(document.querySelectorAll(\'[data-testid="attribute-value-slug"]\'))' +
    ".map((node) => (node.textContent ?? '').trim()).join(',')"
  await page.waitForFunction(`${shown} === ${JSON.stringify(expected.join(','))}`)
}

test.group('Admin — réglages des filtres du catalogue', (group) => {
  useBrowserApp(group)

  test('régler liste multiple, mode ET et axe de déclinaison d’un attribut', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const attribute = await createNamedAttribute('Tailles disponibles')
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())
    const editUrl = `/fr/admin/attributes/${attribute.id}/edit`

    const page = await visit(editUrl)
    assert.isFalse(await multiple(page).isChecked())
    assert.equal(await filterMode(page).inputValue(), 'any')
    assert.isFalse(await variantAxis(page).isChecked())

    await multiple(page).check()
    await filterMode(page).selectOption({ label: 'Toutes les valeurs cochées (ET)' })
    await variantAxis(page).check()
    await saveAttribute(page).click()

    await assertToast(page, 'Attribut mis à jour.')
    await page.waitForURL('**/fr/admin/attributes')

    // Persistance : l'écran d'édition, rechargé en entier, relit la base.
    const reloaded = await visit(editUrl)
    assert.isTrue(await multiple(reloaded).isChecked())
    assert.equal(await filterMode(reloaded).inputValue(), 'all')
    assert.isTrue(await variantAxis(reloaded).isChecked())

    const stored = await Attribute.findOrFail(attribute.id)
    assert.isTrue(stored.isMultiple)
    assert.equal(stored.filterMode, 'all')
    assert.isTrue(stored.isVariantAxis)
  })

  test('un attribut numérique ne propose ni liste multiple ni mode de filtre', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const attribute = await createNamedAttribute('Grammage', { type: 'number', unit: 'g/m²' })
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())

    const page = await visit(`/fr/admin/attributes/${attribute.id}/edit`)

    assert.isTrue(await multiple(page).isDisabled())
    assert.isTrue(await filterMode(page).isDisabled())
    assert.isFalse(await variantAxis(page).isDisabled())
    await page.assertTextContains('body', 'Réservé aux attributs de type « Liste de valeurs ».')

    // L'axe de déclinaison, lui, s'enregistre pour tout type.
    await variantAxis(page).check()
    await saveAttribute(page).click()
    await assertToast(page, 'Attribut mis à jour.')

    const stored = await Attribute.findOrFail(attribute.id)
    assert.isTrue(stored.isVariantAxis)
    assert.isFalse(stored.isMultiple)
    assert.equal(stored.filterMode, 'any')
  })

  test('réordonner les valeurs d’un attribut avec les flèches', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const attribute = await createNamedAttribute('Tailles')
    await createValues(attribute, ['s', 'm', 'l'], (index) => index)
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())

    const page = await visit(`/fr/admin/attributes/${attribute.id}/edit`)
    assert.deepEqual(await shownOrder(page), ['s', 'm', 'l'])
    assert.isTrue(await page.getByRole('button', { name: 'Monter s' }).isDisabled())
    assert.isTrue(await page.getByRole('button', { name: 'Descendre l' }).isDisabled())

    await page.getByRole('button', { name: 'Descendre s' }).click()
    await waitForOrder(page, ['m', 's', 'l'])
    await assertToast(page, 'Ordre des valeurs mis à jour.')

    await page.getByRole('button', { name: 'Monter l' }).click()
    await waitForOrder(page, ['m', 'l', 's'])

    // Persistance : rechargement complet, puis relecture en base.
    await page.reload()
    await waitForHydration(page)
    assert.deepEqual(await shownOrder(page), ['m', 'l', 's'])
    assert.isTrue(await page.getByRole('button', { name: 'Monter m' }).isDisabled())
    assert.deepEqual(await valueOrder(attribute), ['m', 'l', 's'])
  })

  test('ranger un filtre de catégorie sous « plus de filtres »', async ({
    visit,
    browserContext,
    assert,
  }) => {
    const attribute = await createNamedAttribute('Contenance')
    const category = await CategoryFactory.create()
    const link = await CategoryAttributeFactory.merge({
      categoryId: category.id,
      attributeId: attribute.id,
      isFilter: true,
      isDefaultVisible: true,
    }).create()
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())
    const defaultVisible = (scope: Page) => scope.getByLabel('Affiché par défaut pour Contenance')

    const page = await visit(`/fr/admin/categories/${category.id}/edit`)
    await page.getByRole('columnheader', { name: 'Affiché par défaut' }).waitFor()
    assert.isTrue(await defaultVisible(page).isChecked())

    await defaultVisible(page).uncheck()
    await assertToast(page, 'Association mise à jour.')

    // Persistance : rechargement complet, puis relecture en base.
    await page.reload()
    await waitForHydration(page)
    assert.isFalse(await defaultVisible(page).isChecked())
    await link.refresh()
    assert.isFalse(link.isDefaultVisible)

    // Et retour : le réglage se recoche de la même façon.
    await defaultVisible(page).check()
    await assertToast(page, 'Association mise à jour.')
    await link.refresh()
    assert.isTrue(link.isDefaultVisible)
  })
})
