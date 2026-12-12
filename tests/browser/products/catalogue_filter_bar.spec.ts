import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { ProductFactory } from '#database/factories/product_factory'
import { ProductTranslationFactory } from '#database/factories/product_translation_factory'
import Attribute from '#models/attribute'
import AttributeValue from '#models/attribute_value'
import Category from '#models/category'
import Product from '#models/product'
import ProductAttribute from '#models/product_attribute'
import Supplier from '#models/supplier'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'

/**
 * Barre de filtres du catalogue côté acheteur (ADR 0009, incrément 4) : arbre
 * des catégories, filtres de la sous-catégorie, champs de prix, « plus de
 * filtres ». Seed `full`, moteur de recherche éteint : la navigation est servie
 * par PostgreSQL et la barre s'affiche sans compteur.
 *
 * Le seed de démo n'a aucun produit dans « Écriture > Stylos » : les stylos du
 * parcours sont créés ici avec les factories, sur le référentiel semé.
 */
const STYLOS_SLUG = 'ecriture-stylos-bille-roller-gel'

const countLabel = (count: number) => `${count} produit${count > 1 ? 's' : ''}`

async function waitForCount(page: Page, count: number): Promise<void> {
  await page
    .getByTestId('catalogue-count')
    .getByText(countLabel(count), { exact: true })
    .waitFor({ state: 'visible' })
}

/** Nom français d'une entité traduite du référentiel semé. */
function frenchName(entity: {
  slug: string
  translations: { locale: string; name: string }[]
}): string {
  const translation = entity.translations.find((row) => row.locale === 'fr')
  if (!translation) throw new Error(`nom français manquant : ${entity.slug}`)
  return translation.name
}

function categoryBySlug(slug: string): Promise<Category> {
  return Category.query().where('slug', slug).preload('translations').firstOrFail()
}

/** Un stylo publié dans « Stylos », nommé, avec son type d'encre. */
async function createPen(name: string, inkSlug: string): Promise<Product> {
  const supplier = await Supplier.findByOrFail('slug', 'eurogoods')
  const category = await Category.findByOrFail('slug', STYLOS_SLUG)
  const ink = await AttributeValue.findByOrFail('slug', inkSlug)
  const product = await ProductFactory.merge({
    supplierId: supplier.id,
    categoryId: category.id,
  }).create()
  await ProductTranslationFactory.merge({ productId: product.id, locale: 'fr', name }).create()
  await ProductAttribute.create({
    productId: product.id,
    attributeId: ink.attributeId,
    attributeValueId: ink.id,
  })
  return product
}

test.group('Catalogue — barre de filtres acheteur', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test('Écriture > Stylos, « Bille » puis « Roller » : les deux types, retrouvés au rechargement', async ({
    visit,
    assert,
  }) => {
    await createPen('Stylo bille Meridien', 'ballpoint')
    await createPen('Stylo roller Atlas', 'rollerball')
    await createPen('Stylo gel Boreal', 'gel')
    const writing = await categoryBySlug('ecriture')
    const pens = await categoryBySlug(STYLOS_SLUG)
    const inkType = await Attribute.query()
      .where('slug', 'ink-type')
      .preload('translations')
      .firstOrFail()
    const [writingName, pensName, inkName] = [writing, pens, inkType].map(frenchName)

    const page = await visit('/fr/products')
    const tree = page.getByTestId('category-tree')
    const grid = page.getByTestId('catalogue-grid')

    // Premier niveau : la catégorie parente, ajoutée pour l'arbre, inclut ses stylos.
    await tree.getByRole('button', { name: writingName, exact: true }).click()
    await page.waitForURL((url) => url.searchParams.get('categoryId') === String(writing.id))
    await waitForCount(page, 3)

    // Second niveau, déplié sous « Écriture ».
    await tree.getByRole('button', { name: pensName, exact: true }).click()
    await page.waitForURL((url) => url.searchParams.get('categoryId') === String(pens.id))
    await waitForCount(page, 3)

    // Filtre propre à la sous-catégorie : une valeur, puis une seconde (OU).
    const ink = page.getByRole('group', { name: inkName, exact: true })
    await ink.getByLabel('Bille', { exact: true }).check()
    await waitForCount(page, 1)
    await grid.getByText('Stylo bille Meridien').waitFor({ state: 'visible' })

    await ink.getByLabel('Roller', { exact: true }).check()
    await waitForCount(page, 2)
    await grid.getByText('Stylo roller Atlas').waitFor({ state: 'visible' })
    await grid.getByText('Stylo bille Meridien').waitFor({ state: 'visible' })
    assert.equal(await grid.getByText('Stylo gel Boreal').count(), 0)

    // Persistance : catégorie, cases et résultats survivent au rechargement.
    await page.reload()
    await waitForHydration(page)
    const reloadedTree = page.getByTestId('category-tree')
    const reloadedInk = page.getByRole('group', { name: inkName, exact: true })
    assert.equal(
      await reloadedTree
        .getByRole('button', { name: pensName, exact: true })
        .getAttribute('aria-pressed'),
      'true'
    )
    assert.isTrue(await reloadedInk.getByLabel('Bille', { exact: true }).isChecked())
    assert.isTrue(await reloadedInk.getByLabel('Roller', { exact: true }).isChecked())
    assert.isFalse(await reloadedInk.getByLabel('Gel', { exact: true }).isChecked())
    await waitForCount(page, 2)
    await page
      .getByTestId('catalogue-grid')
      .getByText('Stylo roller Atlas')
      .waitFor({ state: 'visible' })
  })

  test('prix : un minimum saisi filtre la grille, donne une pastille et se retire', async ({
    visit,
    assert,
  }) => {
    const all = await Product.query().where('isActive', true)
    const expected = all.filter(
      (product) => product.priceMin !== null && Number(product.priceMin) >= 2
    )
    assert.isAbove(expected.length, 0)
    assert.isBelow(expected.length, all.length)

    const page = await visit('/fr/products')
    const price = page.getByRole('group', { name: 'Prix unitaire HT', exact: true })

    await price.getByLabel('Min', { exact: true }).fill('2')
    await price.getByLabel('Min', { exact: true }).press('Enter')
    await page.waitForURL((url) => url.searchParams.get('priceFrom') === '2')
    await waitForCount(page, expected.length)

    // Persistance : le champ et la pastille reviennent au rechargement.
    await page.reload()
    await waitForHydration(page)
    const reloaded = page.getByRole('group', { name: 'Prix unitaire HT', exact: true })
    assert.equal(await reloaded.getByLabel('Min', { exact: true }).inputValue(), '2')
    await waitForCount(page, expected.length)

    // Retirer la pastille « Prix min. » vide le champ et rend toute la grille.
    await page.locator('[data-chip="priceFrom"]').getByRole('button').click()
    await page.waitForURL((url) => !url.searchParams.has('priceFrom'))
    await waitForCount(page, all.length)
    assert.equal(await reloaded.getByLabel('Min', { exact: true }).inputValue(), '')
  })

  test('« plus de filtres » range les nouveautés, et reste ouvert quand elles sont cochées', async ({
    visit,
    assert,
  }) => {
    const page = await visit('/fr/products')
    const toggle = page.getByTestId('more-filters-toggle')
    const newOnly = page.getByLabel('Nouveautés', { exact: true })

    // Replié d'emblée : le filtre secondaire n'est pas visible.
    assert.isFalse(await newOnly.isVisible())
    // Le stock reste masqué (#325).
    assert.equal(await page.getByRole('group', { name: 'Stock', exact: true }).count(), 0)

    await toggle.click()
    await newOnly.check()
    await page.waitForURL((url) => url.searchParams.get('newOnly') === 'true')

    await page.reload()
    await waitForHydration(page)
    const reloaded = page.getByLabel('Nouveautés', { exact: true })
    await reloaded.waitFor({ state: 'visible' })
    assert.isTrue(await reloaded.isChecked())
  })
})
