import { test } from '@japa/runner'
import type { Page } from 'playwright'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import AttributeValue from '#models/attribute_value'
import Category from '#models/category'
import Product from '#models/product'
import ProductAttribute from '#models/product_attribute'
import { useBrowserApp } from '#tests/browser/utils/browser_setup'
import { waitForHydration } from '#tests/browser/utils/hydration'

/**
 * Filtres du catalogue (ADR 0009) : deux valeurs cochées dans un même filtre
 * donnent l'union, la quantité minimum est un seuil « ≤ N », et un ancien lien
 * « Fabriqué en Europe » ouvre la provenance « Europe ». Seed `full`, navigation
 * sans terme servie par PostgreSQL.
 */
async function crayonIdsOfColor(categoryId: number, valueId: number): Promise<number[]> {
  const rows = await ProductAttribute.query()
    .where('attributeValueId', valueId)
    .whereHas('product', (product) => product.where('categoryId', categoryId))
  return [...new Set(rows.map((row) => row.productId))]
}

const countLabel = (count: number) => `${count} produit${count > 1 ? 's' : ''}`

async function waitForCount(page: Page, count: number): Promise<void> {
  await page
    .getByTestId('catalogue-count')
    .getByText(countLabel(count), { exact: true })
    .waitFor({ state: 'visible' })
}

test.group('Catalogue — filtres', (group) => {
  useBrowserApp(group, { seed: 'full' })

  test('deux valeurs cochées dans un même filtre donnent l’union, et survivent au rechargement', async ({
    visit,
    assert,
  }) => {
    const crayon = await Category.findByOrFail('slug', 'crayon')
    const [blue, red] = [
      await AttributeValue.findByOrFail('slug', 'blue'),
      await AttributeValue.findByOrFail('slug', 'red'),
    ]
    const [blues, reds] = [
      await crayonIdsOfColor(crayon.id, blue.id),
      await crayonIdsOfColor(crayon.id, red.id),
    ]
    const union = new Set([...blues, ...reds])
    // La catégorie de démo n'a pas de filtre propre : on lui rattache la couleur.
    await CategoryAttributeFactory.merge({
      categoryId: crayon.id,
      attributeId: blue.attributeId,
      isFilter: true,
    }).create()
    assert.isAbove(blues.length, 0)
    assert.isAbove(union.size, blues.length)

    const page = await visit(`/fr/products?categoryId=${crayon.id}`)
    // Pastilles des familles : une nuance peut porter le même nom qu'une famille.
    const colors = page
      .getByRole('group', { name: 'Couleur', exact: true })
      .getByTestId('color-families')

    await colors.getByLabel('Bleu', { exact: true }).check()
    await page.waitForURL((url) => url.search.includes('attributeValueIds'))
    await waitForCount(page, blues.length)

    // Seconde valeur du même filtre : la liste s'élargit (OU), elle ne se vide pas.
    await colors.getByLabel('Rouge', { exact: true }).check()
    await waitForCount(page, union.size)

    // Persistance : les deux cases et l'union survivent au rechargement.
    await page.reload()
    await waitForHydration(page)
    const reloaded = page
      .getByRole('group', { name: 'Couleur', exact: true })
      .getByTestId('color-families')
    assert.isTrue(await reloaded.getByLabel('Bleu', { exact: true }).isChecked())
    assert.isTrue(await reloaded.getByLabel('Rouge', { exact: true }).isChecked())
    await waitForCount(page, union.size)
  })

  test('quantité minimum : choisir un seuil « ≤ N » filtre la grille et reste sélectionné', async ({
    visit,
    assert,
  }) => {
    const all = await Product.query().where('isActive', true)
    const expected = all.filter(
      (product) => product.minQuantity !== null && product.minQuantity <= 50
    )
    assert.isAbove(expected.length, 0)
    assert.isBelow(expected.length, all.length)

    const page = await visit('/fr/products')
    const thresholds = page.getByRole('group', { name: 'Quantité minimum', exact: true })

    await thresholds.getByLabel('≤ 50', { exact: true }).check()
    await page.waitForURL((url) => url.searchParams.get('moqMax') === '50')
    await waitForCount(page, expected.length)

    await page.reload()
    await waitForHydration(page)
    const reloaded = page.getByRole('group', { name: 'Quantité minimum', exact: true })
    assert.isTrue(await reloaded.getByLabel('≤ 50', { exact: true }).isChecked())
    // Un seul choix : les autres seuils sont décochés.
    assert.isFalse(await reloaded.getByLabel('≤ 100', { exact: true }).isChecked())
    await waitForCount(page, expected.length)
  })

  test('un ancien lien « Fabriqué en Europe » ouvre la provenance Europe, France incluse', async ({
    visit,
    assert,
  }) => {
    const european = await Product.query()
      .where('isActive', true)
      .whereIn('originZone', ['europe', 'france'])
    assert.isAbove(european.length, 0)

    const page = await visit('/fr/products?madeInEurope=true')

    const origin = page.getByRole('group', { name: 'Provenance', exact: true })
    assert.isTrue(await origin.getByLabel('Europe', { exact: true }).isChecked())
    assert.isFalse(await origin.getByLabel('France', { exact: true }).isChecked())
    // La case « Fabriqué en Europe » n'existe plus.
    assert.equal(await page.getByLabel('Fabriqué en Europe', { exact: true }).count(), 0)
    await waitForCount(page, european.length)
  })
})
