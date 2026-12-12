import { test } from '@japa/runner'
import type { Locator, Page } from 'playwright'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { AttributeValueFactory } from '#database/factories/attribute_value_factory'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import { UserFactory } from '#database/factories/user_factory'
import type Attribute from '#models/attribute'
import type { CatalogueManager } from '#shared/types/attribute'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'

/**
 * Lignes gérées par le référentiel versionné (`managed_by = 'spec'`, ADR 0009) :
 * le back-office les signale par un badge et prévient que les modifications
 * seront écrasées au prochain déploiement. Une ligne `admin` ne montre rien.
 */
const BADGE_LABEL = 'Géré par le référentiel'
const ATTRIBUTE_WARNING =
  'Cet attribut est géré par le référentiel : vos modifications seront écrasées au prochain déploiement.'
const LINKS_WARNING =
  'Certains attributs associés sont gérés par le référentiel : vos modifications sur ces liens seront écrasées au prochain déploiement.'

async function makeAttribute(managedBy: CatalogueManager, name: string): Promise<Attribute> {
  const attribute = await AttributeFactory.merge({ managedBy }).create()
  await attribute.related('translations').create({ locale: 'fr', name, isAuto: false })
  return attribute
}

async function linkToCategory(attribute: Attribute, managedBy: CatalogueManager) {
  const category = await CategoryFactory.create()
  await CategoryAttributeFactory.merge({
    categoryId: category.id,
    attributeId: attribute.id,
    managedBy,
  }).create()
  return category
}

const badge = (scope: Page | Locator) => scope.getByTestId('managed-by-badge')
const warning = (page: Page) => page.getByTestId('managed-by-warning')
const row = (page: Page, name: string) => page.getByRole('row').filter({ hasText: name })

test.group('Admin — badge « géré par le référentiel »', (group) => {
  useBrowserApp(group)

  test('la liste des attributs ne marque que ceux du référentiel', async ({
    visit,
    browserContext,
    assert,
  }) => {
    await makeAttribute('spec', 'Matière référentiel')
    await makeAttribute('admin', 'Finition maison')
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())

    const page = await visit('/fr/admin/attributes')

    await badge(row(page, 'Matière référentiel')).waitFor()
    assert.equal(await badge(row(page, 'Matière référentiel')).innerText(), BADGE_LABEL)
    assert.isNotEmpty(await badge(row(page, 'Matière référentiel')).getAttribute('title'))
    await row(page, 'Finition maison').waitFor()
    assert.equal(await badge(row(page, 'Finition maison')).count(), 0)

    // Le badge vient de la base, pas d'un état client : il survit au rechargement.
    await page.reload()
    await waitForHydration(page)
    await badge(row(page, 'Matière référentiel')).waitFor()
    assert.equal(await badge(page).count(), 1)
  })

  test("l'édition d'un attribut du référentiel affiche le badge, l'encart et marque ses valeurs", async ({
    visit,
    browserContext,
    assert,
  }) => {
    const attribute = await makeAttribute('spec', 'Matière référentiel')
    await AttributeValueFactory.merge({ attributeId: attribute.id, managedBy: 'spec' }).create()
    await AttributeValueFactory.merge({ attributeId: attribute.id, managedBy: 'admin' }).create()
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())

    const page = await visit(`/fr/admin/attributes/${attribute.id}/edit`)

    await warning(page).waitFor()
    const warningText = await warning(page).innerText()
    assert.equal(warningText.trim(), ATTRIBUTE_WARNING)
    await badge(page.locator('header').filter({ hasText: 'Modifier l’attribut' })).waitFor()
    // Un badge près du titre, un sur la seule valeur du référentiel.
    assert.equal(await badge(page).count(), 2)
  })

  test("l'édition d'un attribut géré par l'admin n'affiche ni badge ni encart", async ({
    visit,
    browserContext,
    assert,
  }) => {
    const attribute = await makeAttribute('admin', 'Finition maison')
    await AttributeValueFactory.merge({ attributeId: attribute.id }).create()
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())

    const page = await visit(`/fr/admin/attributes/${attribute.id}/edit`)

    await page.getByRole('heading', { name: 'Valeurs' }).waitFor()
    assert.equal(await badge(page).count(), 0)
    assert.equal(await warning(page).count(), 0)
  })

  test("l'édition d'une catégorie marque un lien du référentiel et affiche l'encart", async ({
    visit,
    browserContext,
    assert,
  }) => {
    const attribute = await makeAttribute('admin', 'Contenance référentiel')
    const category = await linkToCategory(attribute, 'spec')
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())

    const page = await visit(`/fr/admin/categories/${category.id}/edit`)

    await badge(row(page, 'Contenance référentiel')).waitFor()
    assert.equal(await badge(page).count(), 1)
    const warningText = await warning(page).innerText()
    assert.equal(warningText.trim(), LINKS_WARNING)
  })

  test("l'édition d'une catégorie ne signale rien pour un lien géré par l'admin", async ({
    visit,
    browserContext,
    assert,
  }) => {
    const attribute = await makeAttribute('spec', 'Contenance maison')
    const category = await linkToCategory(attribute, 'admin')
    await browserContext.loginAs(await UserFactory.apply('platformAdmin').create())

    const page = await visit(`/fr/admin/categories/${category.id}/edit`)

    await row(page, 'Contenance maison').waitFor()
    assert.equal(await badge(page).count(), 0)
    assert.equal(await warning(page).count(), 0)
  })
})
