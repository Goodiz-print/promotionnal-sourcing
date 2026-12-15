import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import Attribute from '#models/attribute'
import Category from '#models/category'
import Role from '#models/role'
import app from '@adonisjs/core/services/app'
import CatalogueReferentialService from '#services/catalogue_referential_service'
import { ProductFactory } from '#database/factories/product_factory'
import ProductAttribute from '#models/product_attribute'
import AttributeValue from '#models/attribute_value'
import { wantedReferential } from '#database/data/catalogue/spec/referential'
import ReferenceSeeder from '#database/seeders/reference_seeder'
import { CATEGORY_TREE } from '#database/data/catalogue/categories'
import { useDatabase } from '#tests/utils/setup'

function runSeeder() {
  return new ReferenceSeeder(db.connection()).run()
}

async function countOf(table: string): Promise<number> {
  const row = await db.from(table).count('* as total').firstOrFail()
  return Number(row.total)
}

test.group('ReferenceSeeder — référentiel de la production', (group) => {
  useDatabase(group, { seed: 'none' })

  test('sème rôles et permissions : le rôle owner a ses droits', async ({ assert }) => {
    await runSeeder()

    const owner = await Role.query().where('slug', 'owner').preload('permissions').firstOrFail()
    const slugs = owner.permissions.map((permission) => permission.slug)
    assert.includeMembers(slugs, ['organization:manage', 'members:invite', 'billing:manage'])
  })

  test('sème le catalogue de référence : arbre, attributs, labels, techniques', async ({
    assert,
  }) => {
    await runSeeder()

    const categories = await Category.query().whereIn(
      'slug',
      CATEGORY_TREE.map((seed) => seed.slug)
    )
    const attributes = await Attribute.query().whereIn('slug', ['color', 'material'])
    const slugById = new Map(categories.map((category) => [category.id, category.slug]))
    const parentOf = Object.fromEntries(CATEGORY_TREE.map((seed) => [seed.slug, seed.parentSlug]))
    assert.lengthOf(categories, CATEGORY_TREE.length)
    categories.forEach((category) => {
      const parentSlug = category.parentId === null ? null : slugById.get(category.parentId)
      assert.equal(parentSlug, parentOf[category.slug], `parent de ${category.slug}`)
    })
    assert.lengthOf(attributes, 2)
    assert.isAbove(await countOf('certifications'), 0)
    assert.isAbove(await countOf('marking_techniques'), 0)
  })

  test('ne crée aucune donnée de démo', async ({ assert }) => {
    await runSeeder()

    assert.equal(await countOf('users'), 0)
    assert.equal(await countOf('organizations'), 0)
    assert.equal(await countOf('suppliers'), 0)
    assert.equal(await countOf('products'), 0)
    assert.isNull(await Category.findBy('slug', 'crayon'))
  })

  test('relançable : aucun doublon', async ({ assert }) => {
    await runSeeder()
    const categories = await countOf('categories')
    const roles = await countOf('roles')

    await runSeeder()

    assert.equal(await countOf('categories'), categories)
    assert.equal(await countOf('roles'), roles)
  })

  test('second passage : le référentiel des attributs n’écrit rien', async ({ assert }) => {
    await runSeeder()
    const referential = await app.container.make(CatalogueReferentialService)
    const before = await db.from('attribute_values').max('updated_at as at').firstOrFail()

    const diff = await referential.sync()
    await runSeeder()

    const after = await db.from('attribute_values').max('updated_at as at').firstOrFail()
    assert.deepEqual(
      [diff.attributesToSave, diff.valuesToSave, diff.linksToSave].map((rows) => rows.length),
      [0, 0, 0]
    )
    assert.deepEqual(after.at, before.at)
  })

  test('portée reviewed (défaut hors développement) : référentiel d’aujourd’hui et lignes validées, marqués spec', async ({
    assert,
  }) => {
    await runSeeder()

    const base = wantedReferential('reviewed')
    const attributes = await Attribute.query().orderBy('id')
    assert.sameMembers(
      attributes.map((attribute) => attribute.slug),
      base.attributes.map((attribute) => attribute.slug)
    )
    assert.isTrue(attributes.every((attribute) => attribute.managedBy === 'spec'))
    assert.equal(await countOf('category_attributes'), base.links.length)
    assert.equal(await countOf('category_attribute_ranges'), 7)
    const color = attributes.find((attribute) => attribute.slug === 'color')
    assert.isTrue(color?.isMultiple)
    assert.isTrue(color?.isVariantAxis)
    assert.equal(color?.filterMode, 'any')
    // Lignes « Validé » des classeurs : les « Tailles disponibles » du textile.
    const size = attributes.find((attribute) => attribute.slug === 'size')
    assert.isTrue(size?.isVariantAxis)
  })

  test('portée all : charge tous les champs des classeurs, puis ne réécrit rien', async ({
    assert,
  }) => {
    await runSeeder()
    const referential = await app.container.make(CatalogueReferentialService)
    const all = wantedReferential('all')

    await referential.sync({ scope: 'all', mode: 'authoritative' })
    const second = await referential.sync({ scope: 'all', mode: 'authoritative' })

    const size = await Attribute.query().where('slug', 'size').preload('values').firstOrFail()
    assert.equal(await countOf('attributes'), all.attributes.length)
    assert.equal(await countOf('category_attributes'), all.links.length)
    assert.equal(size.filterMode, 'all')
    assert.lengthOf(size.values, 11)
    assert.deepEqual(
      [second.attributesToSave, second.valuesToSave, second.linksToSave].map((rows) => rows.length),
      [0, 0, 0]
    )
  })

  test('retour à la portée reviewed : les lignes disparues sont retirées, sauf celles portées par un produit', async ({
    assert,
  }) => {
    await runSeeder()
    const referential = await app.container.make(CatalogueReferentialService)
    await referential.sync({ scope: 'all', mode: 'authoritative' })
    // Attribut des classeurs non validé : absent de la portée reviewed.
    const headwear = await Attribute.findByOrFail('slug', 'taille-couvre-chef')
    const worn = await AttributeValue.query().where('attributeId', headwear.id).firstOrFail()
    const product = await ProductFactory.with('supplier').with('category').create()
    await ProductAttribute.create({
      productId: product.id,
      attributeId: headwear.id,
      attributeValueId: worn.id,
    })

    const diff = await referential.sync({ scope: 'reviewed', mode: 'authoritative' })

    const reviewed = wantedReferential('reviewed')
    assert.deepEqual(diff.kept, ['attribute:taille-couvre-chef'])
    assert.equal(await countOf('attributes'), reviewed.attributes.length + 1)
    assert.isNotNull(await AttributeValue.find(worn.id))
    assert.equal(await countOf('category_attributes'), reviewed.links.length)
  })

  test('mode bootstrap : une valeur saisie par l’admin n’est pas écrasée', async ({ assert }) => {
    await runSeeder()
    const referential = await app.container.make(CatalogueReferentialService)
    const material = await Attribute.findByOrFail('slug', 'material')
    const cotton = await AttributeValue.query()
      .where('attributeId', material.id)
      .where('slug', 'cotton')
      .firstOrFail()
    await cotton.merge({ synonyms: ['saisi à la main'], managedBy: 'admin' }).save()

    const diff = await referential.sync({ scope: 'all', mode: 'bootstrap' })

    await cotton.refresh()
    const headwear = await Attribute.findByOrFail('slug', 'taille-couvre-chef')
    assert.deepEqual(cotton.synonyms, ['saisi à la main'])
    assert.equal(headwear.managedBy, 'admin')
    assert.deepEqual(diff.attributesToRemove, [])
  })
})
