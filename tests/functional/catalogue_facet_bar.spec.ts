import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import Category from '#models/category'
import CatalogueFacetBarService from '#services/catalogue_facet_bar_service'
import { useDatabase } from '#tests/utils/setup'

/**
 * Attributs filtrables de la barre du catalogue, sans compteur : ceux de la
 * catégorie (propres + hérités) et les attributs communs (couleur, matière).
 */
async function categoryIdBySlug(slug: string): Promise<number> {
  const category = await Category.findByOrFail('slug', slug)
  return category.id
}

test.group('Barre de filtres par catégorie', (group) => {
  useDatabase(group, { seed: 'full' })

  async function service() {
    return app.container.make(CatalogueFacetBarService)
  }

  test('sans catégorie : aucun attribut de catégorie, les attributs communs restent', async ({
    assert,
  }) => {
    const svc = await service()
    const bar = await svc.attributes(null)

    assert.deepEqual(bar.category, [])
    assert.deepEqual(
      bar.common.map((attribute) => attribute.slug),
      ['color', 'color-shade', 'material']
    )
  })

  test('attributs communs : nom traduit, mode de filtre, valeurs dans l’ordre du référentiel', async ({
    assert,
  }) => {
    const svc = await service()
    const { common } = await svc.attributes(null, 'fr')

    const color = common.find((attribute) => attribute.slug === 'color')!
    assert.equal(color.name, 'Couleur')
    assert.equal(color.filterMode, 'any')
    assert.isTrue(color.isDefaultVisible)
    assert.deepEqual(color.ranges, [])
    assert.isAbove(color.values.length, 3)
    assert.deepEqual(
      color.values.map((value) => value.position),
      color.values.map((value) => value.position).toSorted((a, b) => a - b)
    )
    // Chaque nuance pointe vers une famille proposée par l'attribut couleur.
    const shades = common.find((attribute) => attribute.slug === 'color-shade')!
    const familyIds = color.values.map((value) => value.id)
    assert.isAbove(shades.values.length, 0)
    assert.isTrue(shades.values.every((shade) => familyIds.includes(shade.parentValueId!)))
  })

  test('avec catégorie : attributs filtrables propres et hérités', async ({ assert }) => {
    const categoryId = await categoryIdBySlug('casquettes-chapeaux-casquettes')

    const svc = await service()
    const bar = await svc.attributes(categoryId)

    const slugs = bar.category.map((attribute) => attribute.slug)
    // Hérités de l'ancêtre « casquettes-chapeaux » (color, material, color-shade)
    // + propres à la sous-catégorie (cap-*).
    assert.includeMembers(slugs, ['color', 'material', 'color-shade', 'cap-panels'])
    assert.lengthOf(bar.common, 3)
  })
})
