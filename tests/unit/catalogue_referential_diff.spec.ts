import { test } from '@japa/runner'
import {
  coversReferentialRow,
  diffReferential,
  isReferentialDiffEmpty,
  referentialAttributeFields,
  referentialLinkKey,
  referentialValueKey,
} from '#shared/helpers/catalogue_referential_diff'
import type {
  Referential,
  ReferentialAttribute,
  ReferentialDiffInput,
  ReferentialLink,
  ReferentialValue,
} from '#shared/types/catalogue_spec'

function value(slug: string, overrides: Partial<ReferentialValue> = {}): ReferentialValue {
  return {
    slug,
    labels: { fr: slug },
    position: 0,
    synonyms: [],
    hex: null,
    parentKey: null,
    managedBy: 'spec',
    ...overrides,
  }
}

function attribute(
  slug: string,
  overrides: Partial<ReferentialAttribute> = {}
): ReferentialAttribute {
  return {
    slug,
    type: 'enum',
    names: { fr: slug },
    unit: null,
    isFilterable: true,
    isMultiple: false,
    filterMode: 'any',
    isVariantAxis: false,
    managedBy: 'spec',
    values: [],
    ...overrides,
  }
}

function link(attributeSlug: string, overrides: Partial<ReferentialLink> = {}): ReferentialLink {
  return {
    categorySlug: 'mugs',
    attributeSlug,
    isRequiredForPublication: false,
    isFilter: true,
    isDefaultVisible: true,
    position: 10,
    ranges: [],
    managedBy: 'spec',
    ...overrides,
  }
}

const NO_USAGE = { attributeSlugs: new Set<string>(), valueKeys: new Set<string>() }

function diff(
  wanted: Referential,
  current: Referential,
  extra: Partial<ReferentialDiffInput> = {}
) {
  return diffReferential({ wanted, current, usage: NO_USAGE, mode: 'authoritative', ...extra })
}

const SHAPE = attribute('shape', { values: [value('round'), value('square', { position: 1 })] })
const WANTED: Referential = { attributes: [SHAPE], links: [link('shape')] }

test.group('catalogue_referential_diff', () => {
  test('les clés désignent une valeur par son attribut, un lien par sa catégorie', ({ assert }) => {
    assert.equal(referentialValueKey('shape', 'round'), 'shape/round')
    assert.equal(referentialLinkKey(link('shape')), 'mugs/shape')
  })

  test('coversReferentialRow tolère des clés en plus dans les objets, pas dans les tableaux', ({
    assert,
  }) => {
    assert.isTrue(
      coversReferentialRow({ a: 1, names: { fr: 'x', en: 'y' } }, { names: { fr: 'x' } })
    )
    assert.isFalse(coversReferentialRow({ names: { fr: 'x' } }, { names: { fr: 'z' } }))
    assert.isFalse(coversReferentialRow({ names: null }, { names: { fr: 'x' } }))
    assert.isFalse(coversReferentialRow({ list: ['a', 'b'] }, { list: ['a'] }))
    assert.isTrue(coversReferentialRow({ unit: null }, { unit: null }))
  })

  test('referentialAttributeFields rend l’attribut sans ses valeurs, sans le modifier', ({
    assert,
  }) => {
    const fields = referentialAttributeFields(SHAPE)

    assert.notProperty(fields, 'values')
    assert.equal(fields.slug, 'shape')
    assert.lengthOf(SHAPE.values, 2)
  })

  test('base vide : tout est à écrire', ({ assert }) => {
    const result = diff(WANTED, { attributes: [], links: [] })

    assert.deepEqual(result.attributesToSave, [SHAPE])
    assert.deepEqual(
      result.valuesToSave.map((entry) => `${entry.attributeSlug}/${entry.value.slug}`),
      ['shape/round', 'shape/square']
    )
    assert.deepEqual(result.linksToSave, WANTED.links)
    assert.isFalse(isReferentialDiffEmpty(result))
  })

  test('base à jour : rien à écrire, même avec une traduction en plus', ({ assert }) => {
    const current: Referential = {
      attributes: [
        {
          ...SHAPE,
          names: { fr: 'shape', de: 'Form' },
          values: SHAPE.values.map((v) => ({ ...v, labels: { ...v.labels, en: 'x' } })),
        },
      ],
      links: WANTED.links,
    }

    assert.isTrue(isReferentialDiffEmpty(diff(WANTED, current)))
  })

  test('seules les lignes qui diffèrent sont réécrites', ({ assert }) => {
    const current: Referential = {
      attributes: [
        {
          ...SHAPE,
          managedBy: 'admin',
          values: [value('round'), value('square', { position: 7 })],
        },
      ],
      links: [link('shape', { position: 3 })],
    }

    const result = diff(WANTED, current)

    assert.deepEqual(
      result.attributesToSave.map((a) => [a.slug, a.managedBy]),
      [['shape', 'spec']]
    )
    assert.deepEqual(
      result.valuesToSave.map((entry) => [entry.value.slug, entry.value.position]),
      [['square', 1]]
    )
    assert.deepEqual(
      result.linksToSave.map((l) => l.position),
      [10]
    )
  })

  test('une ligne `spec` disparue est retirée ; une ligne `admin` n’est jamais touchée', ({
    assert,
  }) => {
    const current: Referential = {
      attributes: [
        {
          ...SHAPE,
          values: [...SHAPE.values, value('oval'), value('custom', { managedBy: 'admin' })],
        },
        attribute('gone'),
        attribute('mine', { managedBy: 'admin' }),
      ],
      links: [
        link('shape'),
        link('gone'),
        link('mine', { managedBy: 'admin' }),
        link('shape', { categorySlug: 'bowls' }),
      ],
    }

    const result = diff(WANTED, current)

    assert.deepEqual(result.attributesToRemove, ['gone'])
    assert.deepEqual(result.valuesToRemove, [{ attributeSlug: 'shape', valueSlug: 'oval' }])
    assert.deepEqual(result.linksToRemove, [
      { categorySlug: 'mugs', attributeSlug: 'gone' },
      { categorySlug: 'bowls', attributeSlug: 'shape' },
    ])
    assert.deepEqual(result.kept, [])
    assert.lengthOf(result.attributesToSave, 0)
  })

  test('sans perte : attribut et valeur portés par un produit sont gardés, l’attribut détaché', ({
    assert,
  }) => {
    const current: Referential = {
      attributes: [
        { ...SHAPE, values: [...SHAPE.values, value('oval')] },
        attribute('gone', { values: [value('a')] }),
      ],
      links: [link('shape'), link('gone')],
    }
    const usage = { attributeSlugs: new Set(['gone']), valueKeys: new Set(['shape/oval']) }

    const result = diff(WANTED, current, { usage })

    assert.deepEqual(result.attributesToRemove, [])
    assert.deepEqual(result.valuesToRemove, [])
    assert.deepEqual(result.linksToRemove, [{ categorySlug: 'mugs', attributeSlug: 'gone' }])
    assert.deepEqual(result.kept, ['attribute:gone', 'value:shape/oval'])
  })

  test('bootstrap : ne crée que ce qui manque, en `admin`, n’écrase et ne retire rien', ({
    assert,
  }) => {
    const current: Referential = {
      attributes: [
        attribute('shape', {
          names: { fr: 'Forme saisie' },
          values: [value('round', { position: 9 })],
        }),
        attribute('gone'),
      ],
      links: [link('gone')],
    }
    const wanted: Referential = {
      attributes: [SHAPE, attribute('lid', { type: 'boolean' })],
      links: [link('shape'), link('lid')],
    }

    const result = diff(wanted, current, { mode: 'bootstrap' })

    assert.deepEqual(
      result.attributesToSave.map((a) => [a.slug, a.managedBy]),
      [['lid', 'admin']]
    )
    assert.deepEqual(
      result.valuesToSave.map((entry) => [entry.value.slug, entry.value.managedBy]),
      [['square', 'admin']]
    )
    assert.deepEqual(
      result.linksToSave.map((l) => [l.attributeSlug, l.managedBy]),
      [
        ['shape', 'admin'],
        ['lid', 'admin'],
      ]
    )
    assert.deepEqual(result.attributesToRemove, [])
    assert.deepEqual(result.linksToRemove, [])
    assert.deepEqual(result.kept, [])
  })
})
