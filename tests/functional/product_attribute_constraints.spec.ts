import { test } from '@japa/runner'
import db from '@adonisjs/lucid/services/db'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { AttributeValueFactory } from '#database/factories/attribute_value_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { BACKFILL_FEED_SOURCE_SQL } from '#database/product_attribute_source'
import type Attribute from '#models/attribute'
import ProductAttribute from '#models/product_attribute'
import type Product from '#models/product'
import { useDatabase } from '#tests/utils/setup'

/**
 * Garde-fous de `product_attributes` (ADR 0009, migrations `…073` et `…074`) :
 * une ligne porte exactement une valeur, un attribut scalaire n'a qu'une ligne
 * par produit, et l'origine des lignes d'un produit de flux est rétro-remplie.
 */

function product(externalId: string | null = null): Promise<Product> {
  return ProductFactory.with('supplier').with('category').merge({ externalId }).create()
}

/**
 * Une écriture refusée annule la transaction du test : elle est jouée dans un
 * point de reprise, annulé avant de rendre l'erreur.
 */
async function rejection(write: () => Promise<unknown>): Promise<{ constraint?: string } | null> {
  const trx = await db.transaction()
  try {
    await write()
    await trx.rollback()
    return null
  } catch (error) {
    await trx.rollback()
    return error as { constraint?: string }
  }
}

async function scalarRow(target: Product, attribute: Attribute, values: object) {
  return ProductAttribute.create({ productId: target.id, attributeId: attribute.id, ...values })
}

test.group('product_attributes — contraintes de valeur', (group) => {
  useDatabase(group)

  test('une ligne neuve est `manual` et sans oui / non', async ({ assert }) => {
    const row = await scalarRow(await product(), await AttributeFactory.apply('number').create(), {
      valueNumber: '250',
    })
    await row.refresh()

    assert.equal(row.source, 'manual')
    assert.isNull(row.valueBoolean)
  })

  test('un oui / non se lit tel qu’il a été écrit', async ({ assert }) => {
    const attribute = await AttributeFactory.apply('boolean').create()
    const yes = await scalarRow(await product(), attribute, { valueBoolean: true })
    const no = await scalarRow(await product(), attribute, { valueBoolean: false })

    await yes.refresh()
    await no.refresh()
    assert.isTrue(yes.valueBoolean)
    assert.isFalse(no.valueBoolean)
  })

  test('la base refuse deux valeurs scalaires pour un même attribut', async ({ assert }) => {
    const target = await product()
    const attribute = await AttributeFactory.apply('number').create()
    await scalarRow(target, attribute, { valueNumber: '250' })

    const error = await rejection(() => scalarRow(target, attribute, { valueNumber: '300' }))

    assert.equal(error?.constraint, 'product_attributes_scalar_unique')
  })

  test('la base refuse une ligne à deux valeurs', async ({ assert }) => {
    const target = await product()
    const attribute = await AttributeFactory.apply('number').create()

    const error = await rejection(() =>
      scalarRow(target, attribute, { valueNumber: '250', valueBoolean: true })
    )

    assert.equal(error?.constraint, 'product_attributes_single_value_check')
  })

  test('la base refuse une valeur de liste accompagnée d’un nombre', async ({ assert }) => {
    const target = await product()
    const attribute = await AttributeFactory.create()
    const value = await AttributeValueFactory.merge({ attributeId: attribute.id }).create()

    const error = await rejection(() =>
      scalarRow(target, attribute, { attributeValueId: value.id, valueNumber: '2' })
    )

    assert.equal(error?.constraint, 'product_attributes_single_value_check')
  })

  test('la base refuse une ligne sans aucune valeur', async ({ assert }) => {
    const target = await product()
    const attribute = await AttributeFactory.create()

    const error = await rejection(() => scalarRow(target, attribute, {}))

    assert.equal(error?.constraint, 'product_attributes_single_value_check')
  })

  test('une liste multiple garde plusieurs valeurs par produit', async ({ assert }) => {
    const target = await product()
    const attribute = await AttributeFactory.apply('multipleAll').create()
    const values = await AttributeValueFactory.merge({ attributeId: attribute.id }).createMany(2)

    // L'une après l'autre : une seule connexion par test (transaction globale).
    await scalarRow(target, attribute, { attributeValueId: values[0].id })
    await scalarRow(target, attribute, { attributeValueId: values[1].id })

    const rows = await ProductAttribute.query().where('productId', target.id)
    assert.lengthOf(rows, 2)
  })

  test('la base refuse une origine inconnue', async ({ assert }) => {
    const target = await product()
    const attribute = await AttributeFactory.apply('number').create()

    const error = await rejection(() =>
      db.table('product_attributes').insert({
        product_id: target.id,
        attribute_id: attribute.id,
        value_number: 1,
        source: 'guess',
      })
    )

    assert.equal(error?.constraint, 'product_attributes_source_check')
  })
})

test.group('product_attributes — rétro-remplissage de l’origine', (group) => {
  useDatabase(group)

  test('seules les lignes d’un produit de flux passent à `feed`', async ({ assert }) => {
    const attribute = await AttributeFactory.apply('number').create()
    const fromFeed = await scalarRow(await product('FEED-1'), attribute, { valueNumber: '1' })
    const manual = await scalarRow(await product(), attribute, { valueNumber: '2' })

    await db.rawQuery(BACKFILL_FEED_SOURCE_SQL)

    await fromFeed.refresh()
    await manual.refresh()
    assert.equal(fromFeed.source, 'feed')
    assert.equal(manual.source, 'manual')
  })
})

test.group('Référentiel — contraintes des réglages de filtre', (group) => {
  useDatabase(group)

  test('un attribut neuf est une liste simple en OU, tenue par l’admin', async ({ assert }) => {
    const { rows } = await db.rawQuery(
      `INSERT INTO attributes (slug, type, source_locale, created_at)
       VALUES ('defaults-check', 'enum', 'fr', now())
       RETURNING is_multiple, filter_mode, is_variant_axis, managed_by`
    )

    assert.deepEqual(rows[0], {
      is_multiple: false,
      filter_mode: 'any',
      is_variant_axis: false,
      managed_by: 'admin',
    })
  })

  test('la base refuse un mode de filtre ou un gestionnaire inconnu', async ({ assert }) => {
    const attribute = await AttributeFactory.create()

    const mode = await rejection(() =>
      db.from('attributes').where('id', attribute.id).update({ filter_mode: 'maybe' })
    )
    const manager = await rejection(() =>
      db.from('attributes').where('id', attribute.id).update({ managed_by: 'robot' })
    )

    assert.equal(mode?.constraint, 'attributes_filter_mode_check')
    assert.equal(manager?.constraint, 'attributes_managed_by_check')
  })
})
