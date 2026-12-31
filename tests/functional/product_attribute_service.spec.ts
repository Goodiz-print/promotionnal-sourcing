import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { AttributeValueFactory } from '#database/factories/attribute_value_factory'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import { ProductFactory } from '#database/factories/product_factory'
import ProductAttribute from '#models/product_attribute'
import type Attribute from '#models/attribute'
import type AttributeValue from '#models/attribute_value'
import type Category from '#models/category'
import type Product from '#models/product'
import ProductAttributeService from '#services/product_attribute_service'
import { useDatabase } from '#tests/utils/setup'

/**
 * Écriture des valeurs d'attributs d'un produit (ADR 0009) : saisie
 * fournisseur (`manual`, remplace les attributs autorisés) et flux (`feed`,
 * ne recouvre jamais une saisie).
 */

interface Fixture {
  category: Category
  child: Category
  product: Product
  list: Attribute
  values: AttributeValue[]
  weight: Attribute
  flag: Attribute
  text: Attribute
  unlinked: Attribute
  color: Attribute
}

async function fixture(): Promise<Fixture> {
  const category = await CategoryFactory.create()
  const child = await CategoryFactory.merge({ parentId: category.id }).create()
  const list = await AttributeFactory.apply('multipleAll').create()
  const values = await AttributeValueFactory.merge({ attributeId: list.id }).createMany(2)
  const weight = await AttributeFactory.apply('number').merge({ unit: 'g/m²' }).create()
  const flag = await AttributeFactory.apply('boolean').create()
  const text = await AttributeFactory.merge({ type: 'string' }).create()
  const unlinked = await AttributeFactory.apply('number').create()
  const color = await AttributeFactory.merge({ slug: 'color' }).create()

  // Rattachements au parent : le produit de la sous-catégorie en hérite.
  await CategoryAttributeFactory.merge({ categoryId: category.id, attributeId: list.id }).create()
  await CategoryAttributeFactory.merge({ categoryId: category.id, attributeId: weight.id }).create()
  await CategoryAttributeFactory.merge({ categoryId: category.id, attributeId: flag.id }).create()
  await CategoryAttributeFactory.merge({ categoryId: category.id, attributeId: text.id }).create()

  const product = await ProductFactory.with('supplier').merge({ categoryId: child.id }).create()

  return { category, child, product, list, values, weight, flag, text, unlinked, color }
}

async function write(
  target: Product,
  input: Parameters<ProductAttributeService['replaceManual']>[2]
): Promise<void> {
  const service = await app.container.make(ProductAttributeService)
  await db.transaction((trx) => service.replaceManual(trx, target, input))
}

async function rowsOf(target: Product) {
  return ProductAttribute.query().where('productId', target.id).orderBy('id')
}

/** Code d'erreur d'une écriture refusée, `null` si elle passe. */
async function failureCode(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run()
    return null
  } catch (error) {
    return (error as { code?: string }).code ?? null
  }
}

test.group('ProductAttributeService — saisie fournisseur', (group) => {
  useDatabase(group)

  test('écrit les valeurs de liste et les scalaires, en `manual`', async ({ assert }) => {
    const data = await fixture()
    await write(data.product, {
      valueIds: [data.values[0].id],
      scalars: [
        { attributeId: data.weight.id, valueNumber: 250 },
        { attributeId: data.flag.id, valueBoolean: false },
        { attributeId: data.text.id, valueString: 'Papier recyclé' },
      ],
    })

    const rows = await rowsOf(data.product)
    assert.lengthOf(rows, 4)
    assert.isTrue(rows.every((row) => row.source === 'manual'))
    const weight = rows.find((row) => row.attributeId === data.weight.id)
    assert.equal(weight?.valueNumber, '250.00')
    assert.isNull(weight?.attributeValueId)
    assert.isFalse(rows.find((row) => row.attributeId === data.flag.id)?.valueBoolean)
    assert.equal(
      rows.find((row) => row.attributeId === data.text.id)?.valueString,
      'Papier recyclé'
    )
  })

  test('une nouvelle saisie remplace la précédente pour les attributs autorisés', async ({
    assert,
  }) => {
    const data = await fixture()
    await write(data.product, {
      valueIds: [data.values[0].id, data.values[1].id],
      scalars: [{ attributeId: data.weight.id, valueNumber: 80 }],
    })
    await write(data.product, { valueIds: [data.values[1].id], scalars: [] })

    const rows = await rowsOf(data.product)
    assert.deepEqual(
      rows.map((row) => row.attributeValueId),
      [data.values[1].id]
    )
  })

  test('une valeur vide efface la valeur scalaire existante', async ({ assert }) => {
    const data = await fixture()
    await write(data.product, {
      valueIds: [],
      scalars: [{ attributeId: data.flag.id, valueBoolean: true }],
    })
    await write(data.product, { valueIds: [], scalars: [{ attributeId: data.flag.id }] })

    assert.lengthOf(await rowsOf(data.product), 0)
  })

  test('ignore les attributs hors de la catégorie, sans erreur', async ({ assert }) => {
    const data = await fixture()
    await write(data.product, {
      valueIds: [],
      scalars: [{ attributeId: data.unlinked.id, valueNumber: 5 }],
    })

    assert.lengthOf(await rowsOf(data.product), 0)
  })

  test('hérite des attributs de la catégorie parente', async ({ assert }) => {
    const data = await fixture()
    // `weight` n'est rattaché qu'à la catégorie parente.
    await write(data.product, {
      valueIds: [],
      scalars: [{ attributeId: data.weight.id, valueNumber: 120 }],
    })

    assert.lengthOf(await rowsOf(data.product), 1)
  })

  test('accepte les attributs communs (couleur) sans rattachement', async ({ assert }) => {
    const data = await fixture()
    const color = await AttributeValueFactory.merge({ attributeId: data.color.id }).create()
    await write(data.product, { valueIds: [color.id], scalars: [] })

    const rows = await rowsOf(data.product)
    assert.deepEqual(
      rows.map((row) => row.attributeValueId),
      [color.id]
    )
  })

  test('une valeur hors type est refusée (nombre négatif, texte vide)', async ({ assert }) => {
    const data = await fixture()
    const negative = await failureCode(() =>
      write(data.product, {
        valueIds: [],
        scalars: [{ attributeId: data.weight.id, valueNumber: -1 }],
      })
    )
    const blank = await failureCode(() =>
      write(data.product, {
        valueIds: [],
        scalars: [{ attributeId: data.text.id, valueString: '   ' }],
      })
    )

    assert.equal(negative, 'E_PRODUCT_ATTRIBUTE_VALUE_INVALID')
    assert.equal(blank, 'E_PRODUCT_ATTRIBUTE_VALUE_INVALID')
  })

  test('conserve les lignes des attributs hors catégorie', async ({ assert }) => {
    const data = await fixture()
    await ProductAttribute.create({
      productId: data.product.id,
      attributeId: data.unlinked.id,
      valueNumber: '7',
      source: 'feed',
    })
    await write(data.product, { valueIds: [], scalars: [] })

    const rows = await rowsOf(data.product)
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].source, 'feed')
  })
})

test.group('ProductAttributeService — flux fournisseur', (group) => {
  useDatabase(group)

  test('remplace les lignes du flux, sans toucher aux saisies', async ({ assert }) => {
    const data = await fixture()
    const service = await app.container.make(ProductAttributeService)
    const [first, second] = data.values

    await db.transaction((trx) =>
      service.replaceFromFeed(trx, data.product, [
        { attributeId: data.list.id, attributeValueId: first.id },
      ])
    )
    await db.transaction((trx) =>
      service.replaceFromFeed(trx, data.product, [
        { attributeId: data.list.id, attributeValueId: second.id },
      ])
    )

    const rows = await rowsOf(data.product)
    assert.deepEqual(
      rows.map((row) => [row.source, row.attributeValueId]),
      [['feed', second.id]]
    )
  })

  test('ne recouvre jamais un attribut saisi à la main', async ({ assert }) => {
    const data = await fixture()
    const service = await app.container.make(ProductAttributeService)
    const [first, second] = data.values
    await write(data.product, { valueIds: [first.id], scalars: [] })

    await db.transaction((trx) =>
      service.replaceFromFeed(trx, data.product, [
        { attributeId: data.list.id, attributeValueId: second.id },
      ])
    )

    const rows = await rowsOf(data.product)
    assert.deepEqual(
      rows.map((row) => [row.source, row.attributeValueId]),
      [['manual', first.id]]
    )
  })

  test('une saisie manuelle ensuite remplace les lignes du flux', async ({ assert }) => {
    const data = await fixture()
    const service = await app.container.make(ProductAttributeService)
    const [first, second] = data.values
    await db.transaction((trx) =>
      service.replaceFromFeed(trx, data.product, [
        { attributeId: data.list.id, attributeValueId: first.id },
      ])
    )

    await write(data.product, { valueIds: [second.id], scalars: [] })

    const rows = await rowsOf(data.product)
    assert.deepEqual(
      rows.map((row) => [row.source, row.attributeValueId]),
      [['manual', second.id]]
    )
  })
})

test.group('ProductAttributeService — facettes de catégorie', (group) => {
  useDatabase(group)

  test('categoryFacets : vide sans catégorie, attributs de la catégorie avec leurs valeurs', async ({
    assert,
  }) => {
    const data = await fixture()
    const service = await app.container.make(ProductAttributeService)

    assert.deepEqual(await service.categoryFacets(null, 'fr'), [])
    const facets = await service.categoryFacets(data.child.id, 'fr')
    const ids = facets.map((facet) => facet.attributeId)
    assert.includeMembers(ids, [data.list.id, data.weight.id, data.flag.id, data.text.id])
    assert.lengthOf(facets.find((facet) => facet.attributeId === data.list.id)?.values ?? [], 2)
  })
})

test.group('ProductAttributeService — axes de déclinaison', (group) => {
  useDatabase(group)

  /** Axes communs (couleur, nuance), taille de la catégorie parente, intrus. */
  async function axesFixture() {
    const parent = await CategoryFactory.create()
    const child = await CategoryFactory.merge({ parentId: parent.id }).create()
    const axis = { isVariantAxis: true }
    const color = await AttributeFactory.merge({ slug: 'color', ...axis }).create()
    const shade = await AttributeFactory.merge({ slug: 'color-shade', ...axis }).create()
    const material = await AttributeFactory.merge({ slug: 'material' }).create()
    const size = await AttributeFactory.merge({ slug: 'size', ...axis }).create()
    const otherAxis = await AttributeFactory.merge(axis).create()
    const plainList = await AttributeFactory.create()
    await AttributeValueFactory.merge({ attributeId: size.id }).createMany(2)
    await CategoryAttributeFactory.merge({ categoryId: parent.id, attributeId: size.id }).create()
    await CategoryAttributeFactory.merge({
      categoryId: parent.id,
      attributeId: plainList.id,
    }).create()
    return { child, color, shade, material, size, otherAxis, plainList }
  }

  test('sans catégorie : couleur et nuance seulement', async ({ assert }) => {
    await axesFixture()
    const service = await app.container.make(ProductAttributeService)

    const axes = await service.variantAxes(null)

    assert.deepEqual(
      axes.map((axis) => axis.slug),
      ['color', 'color-shade']
    )
  })

  test('catégorie : axes hérités des ancêtres, avec leurs valeurs ; ni liste ni axe étranger', async ({
    assert,
  }) => {
    const data = await axesFixture()
    const service = await app.container.make(ProductAttributeService)

    const axes = await service.variantAxes(data.child.id)

    assert.deepEqual(
      axes.map((axis) => axis.id),
      [data.color.id, data.shade.id, data.size.id]
    )
    assert.lengthOf(axes.find((axis) => axis.id === data.size.id)?.values ?? [], 2)
    assert.notInclude(
      axes.map((axis) => axis.id),
      data.material.id
    )
  })

  test('un attribut qui cesse d’être un axe n’est plus proposé', async ({ assert }) => {
    const data = await axesFixture()
    await data.size.merge({ isVariantAxis: false }).save()
    const service = await app.container.make(ProductAttributeService)

    const axes = await service.variantAxes(data.child.id)

    assert.deepEqual(
      axes.map((axis) => axis.slug),
      ['color', 'color-shade']
    )
  })
})

test.group('ProductAttributeService — ordre des axes de déclinaison', (group) => {
  useDatabase(group)

  test('communs d’abord, puis ordre du classeur de la catégorie (pas l’ordre alphabétique)', async ({
    assert,
  }) => {
    const category = await CategoryFactory.create()
    const axis = { isVariantAxis: true }
    await AttributeFactory.merge({ slug: 'color-shade', ...axis }).create()
    await AttributeFactory.merge({ slug: 'color', ...axis }).create()
    const zeta = await AttributeFactory.merge({ slug: 'a-zeta', ...axis }).create()
    const alpha = await AttributeFactory.merge({ slug: 'z-alpha', ...axis }).create()
    await CategoryAttributeFactory.merge({
      categoryId: category.id,
      attributeId: alpha.id,
      position: 1,
    }).create()
    await CategoryAttributeFactory.merge({
      categoryId: category.id,
      attributeId: zeta.id,
      position: 2,
    }).create()
    const service = await app.container.make(ProductAttributeService)

    const axes = await service.variantAxes(category.id)

    assert.deepEqual(
      axes.map((item) => item.slug),
      ['color', 'color-shade', 'z-alpha', 'a-zeta']
    )
  })
})
