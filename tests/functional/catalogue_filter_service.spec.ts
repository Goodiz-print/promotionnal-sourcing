import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Attribute from '#models/attribute'
import Category from '#models/category'
import CatalogueFilterService from '#services/catalogue_filter_service'
import { newProductWindowStart } from '#services/new_product_window'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import { useDatabase } from '#tests/utils/setup'

/**
 * Lecture de l'URL et traduction unique des filtres (ADR 0009), sur le
 * référentiel du seed : regroupement par attribut, couleur à deux niveaux,
 * catégorie parente, provenance, et nettoyage de ce que le référentiel ignore.
 */
async function valueId(attributeSlug: string, valueSlug: string): Promise<number> {
  const row = await db
    .from('attribute_values')
    .join('attributes', 'attributes.id', 'attribute_values.attribute_id')
    .where('attributes.slug', attributeSlug)
    .where('attribute_values.slug', valueSlug)
    .select('attribute_values.id')
    .firstOrFail()
  return row.id
}

test.group('Filtres du catalogue — service', (group) => {
  useDatabase(group, { seed: 'full' })

  const service = () => app.container.make(CatalogueFilterService)

  test('read : lecture tolérante, ancien lien `madeInEurope` lu comme la zone Europe', async ({
    assert,
  }) => {
    const catalogueFilters = await service()
    const filters = await catalogueFilters.read({ search: ' mug ', madeInEurope: '1' })

    assert.deepEqual(filters, {
      ...EMPTY_CATALOGUE_FILTERS,
      search: 'mug',
      originZones: ['europe'],
    })
  })

  test('read : tranche et oui / non d’un attribut inconnu écartés', async ({ assert }) => {
    const numeric = await Attribute.query().where('type', 'number').firstOrFail()
    const flag = await Attribute.query().where('type', 'boolean').firstOrFail()
    const list = await Attribute.findByOrFail('slug', 'material')

    const catalogueFilters = await service()
    const filters = await catalogueFilters.read({
      attributeRanges: [`${numeric.slug}:0:500`, 'attribut-inconnu:1:2'],
      attributeFlagIds: [String(flag.id), String(list.id), '99999999'],
      attributeValueIds: ['99999999'],
    })

    assert.deepEqual(filters.attributeRanges, [{ slug: numeric.slug, minValue: 0, maxValue: 500 }])
    assert.deepEqual(filters.attributeFlagIds, [flag.id])
    // Une valeur inconnue reste une contrainte : elle ne doit pas élargir les résultats.
    assert.deepEqual(filters.attributeValueIds, [99999999])
  })

  test('context : référentiel en cache et début de la fenêtre « Nouveautés »', async ({
    assert,
  }) => {
    const catalogueFilters = await service()
    const context = await catalogueFilters.context()
    const blue = await valueId('color', 'blue')

    assert.equal(context.referential.values.get(blue)?.parentValueId, null)
    assert.isAbove(context.referential.categories.size, 0)
    assert.equal(context.newProductsSince, Math.trunc(newProductWindowStart().toSeconds()))
    assert.equal(
      DateTime.fromSeconds(context.newProductsSince).toISODate(),
      DateTime.now().minus({ months: 6 }).toISODate()
    )
  })

  test('engineFilter : groupes par attribut, couleur, catégorie parente, Europe, nouveautés', async ({
    assert,
  }) => {
    const [blue, navy, cotton, polyester] = [
      await valueId('color', 'blue'),
      await valueId('color-shade', 'bleu-marine'),
      await valueId('material', 'cotton'),
      await valueId('material', 'polyester'),
    ]
    const flag = await Attribute.query().where('type', 'boolean').firstOrFail()
    const parent = await Category.query().whereNull('parentId').has('children').firstOrFail()
    const children = await Category.query().where('parentId', parent.id)
    const filters = {
      ...EMPTY_CATALOGUE_FILTERS,
      categoryId: parent.id,
      attributeValueIds: [blue, navy, cotton, polyester, 99999999],
      attributeFlagIds: [flag.id],
      originZones: ['europe' as const],
      newOnly: true,
    }

    const catalogueFilters = await service()
    const filter = await catalogueFilters.engineFilter(filters)

    assert.includeMembers(filter.categoryIds!, [parent.id, ...children.map((child) => child.id)])
    assert.deepEqual(filter.color, { familyIds: [blue], shadeIds: [navy] })
    assert.deepEqual(filter.attributeGroups, [
      { slug: 'material', mode: 'any', valueIds: [cotton, polyester] },
    ])
    assert.deepEqual(filter.attributeValueIds, [99999999])
    assert.deepEqual(filter.attributeFlags, [flag.slug])
    assert.deepEqual(filter.originZones, ['europe', 'france'])
    const { newProductsSince } = await catalogueFilters.context()
    assert.equal(filter.releasedAfter, newProductsSince)

    // Facette comptée : sa sélection est retirée, le reste est inchangé.
    const withoutColor = await catalogueFilters.engineFilter(filters, 'color')
    assert.deepEqual(withoutColor, { ...filter, color: null })
  })
})
