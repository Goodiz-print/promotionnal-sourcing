import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { ProductFactory } from '#database/factories/product_factory'
import Attribute from '#models/attribute'
import Category from '#models/category'
import Supplier from '#models/supplier'
import ProductAttribute from '#models/product_attribute'
import type Product from '#models/product'
import ProductDetailTransformer from '#transformers/product_detail_transformer'
import ProductEditTransformer from '#transformers/product_edit_transformer'

/**
 * Valeurs scalaires (nombre, oui / non, texte) d'un produit exposées à la
 * saisie fournisseur et à la fiche publique (ADR 0009). Les lignes sont
 * construites sans base : seules les formes exposées comptent.
 */

function scalarRow(
  attributeId: number,
  values: Partial<Pick<ProductAttribute, 'valueNumber' | 'valueBoolean' | 'valueString'>>,
  attribute?: Partial<Attribute>
): ProductAttribute {
  const row = Object.assign(new ProductAttribute(), {
    attributeId,
    attributeValueId: null,
    valueNumber: null,
    valueBoolean: null,
    valueString: null,
    source: 'manual',
    ...values,
  })
  if (attribute) {
    row.$setRelated(
      'attribute',
      Object.assign(new Attribute(), {
        slug: 'grammage',
        translations: [],
        sourceLocale: 'fr',
        ...attribute,
      })
    )
  }
  return row
}

async function product(relations: { productAttributes: ProductAttribute[] }): Promise<Product> {
  const row = await ProductFactory.merge({
    id: 1,
    supplierId: 1,
    categoryId: 1,
    slug: 'tote',
    createdAt: DateTime.fromISO('2026-12-01T10:00:00.000Z', { zone: 'utc' }),
  }).make()
  ;(
    [
      'translations',
      'images',
      'variants',
      'priceTiers',
      'documents',
      'certifications',
      'attributeValues',
      'markingPositions',
      'markingPriceTiers',
    ] as const
  ).forEach((relation) => row.$setRelated(relation, []))
  row.$setRelated('packaging', null)
  row.$setRelated('productAttributes', relations.productAttributes)
  row.$setRelated(
    'supplier',
    Object.assign(new Supplier(), { slug: 'pf-concept', country: 'FR', translations: [] })
  )
  row.$setRelated(
    'category',
    Object.assign(new Category(), { slug: 'tote-bags', sourceLocale: 'fr', translations: [] })
  )
  return row
}

test.group('Valeurs scalaires des attributs — transformers', () => {
  test('ProductEditTransformer expose nombre, oui / non et texte, `null` quand absent', async ({
    assert,
  }) => {
    const row = await product({
      productAttributes: [
        scalarRow(5, { valueNumber: '250.00' }),
        scalarRow(6, { valueBoolean: true }),
        scalarRow(7, { valueString: 'Papier recyclé' }),
      ],
    })

    const output = new ProductEditTransformer(row, () => '', 'fr').toObject()

    assert.deepEqual(output.attributeScalars, [
      { attributeId: 5, valueNumber: 250, valueBoolean: null, valueString: null },
      { attributeId: 6, valueNumber: null, valueBoolean: true, valueString: null },
      { attributeId: 7, valueNumber: null, valueBoolean: null, valueString: 'Papier recyclé' },
    ])
  })

  test('ProductDetailTransformer : nombre sans zéros, unité et oui / non', async ({ assert }) => {
    const row = await product({
      productAttributes: [
        scalarRow(5, { valueNumber: '250.00' }, { slug: 'grammage', unit: 'g/m²' }),
        scalarRow(6, { valueBoolean: false }, { slug: 'recyclable', unit: null }),
      ],
    })

    const output = new ProductDetailTransformer(row, 'fr', () => '').toObject()

    assert.deepEqual(output.attributes, [
      {
        attributeSlug: 'grammage',
        attributeName: null,
        label: '250',
        unit: 'g/m²',
        valueBoolean: null,
      },
      {
        attributeSlug: 'recyclable',
        attributeName: null,
        label: null,
        unit: null,
        valueBoolean: false,
      },
    ])
  })
})
