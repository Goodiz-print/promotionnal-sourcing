import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { AttributeValueFactory } from '#database/factories/attribute_value_factory'
import { CategoryAttributeFactory } from '#database/factories/category_attribute_factory'
import type Attribute from '#models/attribute'
import AttributeTranslation from '#models/attribute_translation'
import type AttributeValue from '#models/attribute_value'
import AttributeValueTranslation from '#models/attribute_value_translation'
import AttributeTransformer from '#transformers/attribute_transformer'
import AttributeValueTransformer from '#transformers/attribute_value_transformer'
import AttributeAdminTransformer from '#transformers/attribute_admin_transformer'
import AttributeEditTransformer from '#transformers/attribute_edit_transformer'
import CategoryAttributeEditTransformer from '#transformers/category_attribute_edit_transformer'
import type { Locale } from '#shared/types/i18n'

/**
 * Transformers du référentiel d'attributs : réglages de filtre (ADR 0009)
 * exposés à l'écran, et `managedBy` réservé au back-office.
 */
const CREATED_AT = DateTime.fromISO('2026-12-01T10:00:00.000Z', { zone: 'utc' })

function translation(name: string, locale: Locale = 'fr'): AttributeTranslation {
  return new AttributeTranslation().fill({ locale, name, isAuto: false })
}

function valueTranslation(label: string, locale: Locale = 'fr'): AttributeValueTranslation {
  return new AttributeValueTranslation().fill({ locale, label, isAuto: false })
}

async function sizeAttribute(): Promise<Attribute> {
  const attribute = await AttributeFactory.apply('multipleAll')
    .apply('spec')
    .merge({ id: 7, slug: 'size', isVariantAxis: true, createdAt: CREATED_AT, updatedAt: null })
    .make()
  attribute.$setRelated('translations', [translation('Taille'), translation('Size', 'en')])
  return attribute
}

async function sizeValue(): Promise<AttributeValue> {
  const value = await AttributeValueFactory.merge({
    id: 31,
    attributeId: 7,
    slug: 'xl',
    value: 'xl',
    position: 5,
    managedBy: 'spec',
    createdAt: CREATED_AT,
    updatedAt: null,
  }).make()
  value.$setRelated('translations', [valueTranslation('XL')])
  return value
}

test.group('Transformers — attributs', () => {
  test('AttributeTransformer expose les réglages de filtre, pas le gestionnaire', async ({
    assert,
  }) => {
    const output = new AttributeTransformer(await sizeAttribute(), 'en').toObject()

    assert.deepEqual(output, {
      id: 7,
      slug: 'size',
      type: 'enum',
      unit: null,
      isFilterable: true,
      isMultiple: true,
      filterMode: 'all',
      isVariantAxis: true,
      name: 'Size',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: null,
    })
    assert.notProperty(output, 'managedBy')
  })

  test('AttributeValueTransformer expose le rang de la valeur, pas le gestionnaire', async ({
    assert,
  }) => {
    const output = new AttributeValueTransformer(await sizeValue(), 'fr').toObject()

    assert.deepEqual(output, {
      id: 31,
      attributeId: 7,
      value: 'xl',
      slug: 'xl',
      synonyms: [],
      label: 'XL',
      hex: null,
      parentValueId: null,
      position: 5,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: null,
    })
    assert.notProperty(output, 'managedBy')
  })

  test('AttributeValueTransformer rend un libellé nul sans traduction', async ({ assert }) => {
    const value = await sizeValue()
    value.$setRelated('translations', [])

    assert.isNull(new AttributeValueTransformer(value, 'fr').toObject().label)
  })

  test('AttributeAdminTransformer expose réglages, gestionnaire et compteurs', async ({
    assert,
  }) => {
    const attribute = await sizeAttribute()
    attribute.$extras.values_count = '11'
    attribute.$extras.products_count = 4

    assert.deepEqual(new AttributeAdminTransformer(attribute, 'fr').toObject(), {
      id: 7,
      slug: 'size',
      name: 'Taille',
      type: 'enum',
      unit: null,
      isFilterable: true,
      isMultiple: true,
      filterMode: 'all',
      isVariantAxis: true,
      managedBy: 'spec',
      valuesCount: 11,
      productsCount: 4,
    })
  })

  test('AttributeAdminTransformer compte zéro sans agrégat', async ({ assert }) => {
    const output = new AttributeAdminTransformer(await sizeAttribute(), 'fr').toObject()

    assert.equal(output.valuesCount, 0)
    assert.equal(output.productsCount, 0)
  })

  test('AttributeEditTransformer expose réglages, gestionnaire et rang des valeurs', async ({
    assert,
  }) => {
    const attribute = await sizeAttribute()
    const value = await sizeValue()
    value.$extras.products_count = 2
    attribute.$setRelated('values', [value])

    const output = new AttributeEditTransformer(attribute).toObject()

    assert.equal(output.isMultiple, true)
    assert.equal(output.filterMode, 'all')
    assert.equal(output.isVariantAxis, true)
    assert.equal(output.managedBy, 'spec')
    assert.deepEqual(output.translations.fr, { name: 'Taille', isAuto: false })
    assert.deepEqual(output.translations.de, { name: '', isAuto: false })
    assert.deepEqual(output.values, [
      {
        id: 31,
        slug: 'xl',
        sourceLocale: 'fr',
        label: 'XL',
        synonyms: [],
        position: 5,
        managedBy: 'spec',
        productsCount: 2,
      },
    ])
  })
})

test.group('Transformers — attribut d’une catégorie', () => {
  test('CategoryAttributeEditTransformer expose la visibilité par défaut et le gestionnaire', async ({
    assert,
  }) => {
    const pivot = await CategoryAttributeFactory.merge({
      id: 3,
      categoryId: 9,
      attributeId: 7,
      isRequiredForPublication: true,
      isFilter: true,
      isDefaultVisible: false,
      managedBy: 'spec',
      position: 4,
    }).make()
    pivot.$setRelated('attribute', await sizeAttribute())

    assert.deepEqual(new CategoryAttributeEditTransformer(pivot, 'fr').toObject(), {
      id: 3,
      attributeId: 7,
      slug: 'size',
      name: 'Taille',
      type: 'enum',
      unit: null,
      isRequiredForPublication: true,
      isFilter: true,
      isDefaultVisible: false,
      managedBy: 'spec',
      position: 4,
      ranges: [],
    })
  })
})
