import { test } from '@japa/runner'
import {
  attributeBounds,
  buildCategoryTree,
  commonFilterKeys,
  countAttributeSelections,
  countMoreFilters,
  expandedCategoryId,
  facetControl,
  isFacetOptionVisible,
  layoutBarAttributes,
  moqThresholdChoices,
  normalizeBounds,
  withAttributeBounds,
} from '#shared/helpers/catalogue_filter_bar'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import { MATERIAL_ATTRIBUTE_SLUG as SPEC_MATERIAL_SLUG } from '#shared/helpers/catalogue_spec'
import {
  COLOR_ATTRIBUTE_SLUG,
  COLOR_SHADE_ATTRIBUTE_SLUG,
  COMMON_FILTER_ATTRIBUTE_SLUGS,
  COMMON_FILTER_KEYS,
  COMMON_FILTER_REGISTRY,
  MATERIAL_ATTRIBUTE_SLUG,
} from '#shared/types/catalogue_filters'
import type { CategoryFacetType, CategoryType } from '#shared/types/category'
import { MATERIAL_ATTRIBUTE_SLUG as ECO_MATERIAL_SLUG } from '#shared/types/certification'

function facet(overrides: Partial<CategoryFacetType> & { slug: string }): CategoryFacetType {
  return {
    attributeId: 1,
    name: overrides.slug,
    type: 'enum',
    unit: null,
    position: 0,
    isDefaultVisible: true,
    isMultiple: false,
    filterMode: 'any',
    flagCount: null,
    values: [],
    ranges: [],
    ...overrides,
  }
}

const value = (id: number, attributeId: number) => ({
  id,
  attributeId,
  value: `v${id}`,
  label: `Valeur ${id}`,
  slug: `v${id}`,
  synonyms: [],
  hex: null,
  parentValueId: null,
  position: 0,
  createdAt: '2026-12-12T00:00:00.000Z',
  updatedAt: null,
  count: null,
})

function category(id: number, parentId: number | null, name: string | null = null): CategoryType {
  return {
    id,
    name,
    slug: `cat-${id}`,
    parentId,
    description: null,
    synonyms: [],
    createdAt: '2026-12-12T00:00:00.000Z',
    updatedAt: null,
  }
}

test.group('Registre des filtres communs', () => {
  test('fixe l’ordre du classeur et la place de chaque filtre', ({ assert }) => {
    assert.deepEqual(commonFilterKeys('default'), [
      'category',
      'origin',
      'color',
      'material',
      'price',
      'moq',
      'eco',
      'supplier',
    ])
    assert.deepEqual(commonFilterKeys('more'), ['certifications', 'newOnly'])
    // Stock : masqué (#325).
    assert.deepEqual(commonFilterKeys('hidden'), ['stock'])
  })

  test('déclare chaque filtre commun une seule fois', ({ assert }) => {
    assert.sameMembers(
      COMMON_FILTER_REGISTRY.map((filter) => filter.key),
      [...COMMON_FILTER_KEYS]
    )
    assert.lengthOf(COMMON_FILTER_REGISTRY, COMMON_FILTER_KEYS.length)
  })

  test('porte les slugs couleur, nuance et matière, que les autres modules relisent', ({
    assert,
  }) => {
    assert.deepEqual(COMMON_FILTER_ATTRIBUTE_SLUGS, ['color', 'color-shade', 'material'])
    assert.deepEqual(COMMON_FILTER_ATTRIBUTE_SLUGS, [
      COLOR_ATTRIBUTE_SLUG,
      COLOR_SHADE_ATTRIBUTE_SLUG,
      MATERIAL_ATTRIBUTE_SLUG,
    ])
    assert.equal(SPEC_MATERIAL_SLUG, MATERIAL_ATTRIBUTE_SLUG)
    assert.equal(ECO_MATERIAL_SLUG, MATERIAL_ATTRIBUTE_SLUG)
  })

  test('commonFilterKeys lit le registre qu’on lui donne', ({ assert }) => {
    const registry = [
      { key: 'price', visibility: 'more', attributeSlugs: [] },
      { key: 'origin', visibility: 'default', attributeSlugs: [] },
      { key: 'moq', visibility: 'more', attributeSlugs: [] },
    ] as const
    assert.deepEqual(commonFilterKeys('more', registry), ['price', 'moq'])
  })
})

test.group('Barre de filtres — options et contrôles', () => {
  test('isFacetOptionVisible : sans compteur tout s’affiche', ({ assert }) => {
    assert.isTrue(isFacetOptionVisible({ count: 0, selected: false, hasCounts: false }))
    assert.isTrue(isFacetOptionVisible({ count: null, selected: false, hasCounts: true }))
  })

  test('isFacetOptionVisible : avec compteurs, une option vide est masquée sauf cochée', ({
    assert,
  }) => {
    assert.isFalse(isFacetOptionVisible({ count: 0, selected: false, hasCounts: true }))
    assert.isTrue(isFacetOptionVisible({ count: 0, selected: true, hasCounts: true }))
    assert.isTrue(isFacetOptionVisible({ count: 3, selected: false, hasCounts: true }))
  })

  test('facetControl : un contrôle par type d’attribut', ({ assert }) => {
    const range = { minValue: 0, maxValue: 10, count: null }
    assert.equal(facetControl({ type: 'boolean', ranges: [] }), 'flag')
    assert.equal(facetControl({ type: 'number', ranges: [] }), 'bounds')
    assert.equal(facetControl({ type: 'number', ranges: [range] }), 'options')
    assert.equal(facetControl({ type: 'enum', ranges: [] }), 'options')
    assert.equal(facetControl({ type: 'string', ranges: [] }), 'options')
  })
})

test.group('Barre de filtres — répartition des attributs', () => {
  test('couleur et matière présentes des deux côtés ne sont gardées qu’une fois', ({ assert }) => {
    const type = facet({ slug: 'ink-type', attributeId: 5 })
    const layout = layoutBarAttributes(
      [
        facet({ slug: 'color', attributeId: 1, name: 'catégorie' }),
        type,
        facet({ slug: 'material', attributeId: 3, name: 'catégorie' }),
      ],
      [
        facet({ slug: 'color', attributeId: 1, name: 'commun' }),
        facet({ slug: 'color-shade', attributeId: 2, name: 'commun' }),
        facet({ slug: 'material', attributeId: 3, name: 'commun' }),
      ]
    )

    assert.deepEqual(layout.categoryDefault, [type])
    assert.deepEqual(layout.categoryMore, [])
    assert.sameMembers(Object.keys(layout.common), ['color', 'color-shade', 'material'])
    // La version commune l'emporte.
    assert.equal(layout.common.color.name, 'commun')
    assert.equal(layout.common.material.name, 'commun')
  })

  test('sans barre commune, l’attribut de la catégorie sert de repli', ({ assert }) => {
    const layout = layoutBarAttributes([facet({ slug: 'material', name: 'catégorie' })], [])

    assert.equal(layout.common.material.name, 'catégorie')
    assert.deepEqual(layout.categoryDefault, [])
  })

  test('garde l’ordre reçu et range les filtres non « affichés par défaut » à part', ({
    assert,
  }) => {
    const layout = layoutBarAttributes(
      [
        facet({ slug: 'type', attributeId: 1 }),
        facet({ slug: 'refillable', attributeId: 2, isDefaultVisible: false }),
        facet({ slug: 'tip', attributeId: 3 }),
        facet({ slug: 'length', attributeId: 4, isDefaultVisible: false }),
      ],
      []
    )

    assert.deepEqual(
      layout.categoryDefault.map((attribute) => attribute.slug),
      ['type', 'tip']
    )
    assert.deepEqual(
      layout.categoryMore.map((attribute) => attribute.slug),
      ['refillable', 'length']
    )
  })

  test('un attribut non commun de la barre commune est ignoré', ({ assert }) => {
    const layout = layoutBarAttributes([], [facet({ slug: 'ink-type' })])
    assert.deepEqual(layout.common, {})
  })
})

test.group('Barre de filtres — « plus de filtres »', () => {
  const hidden = [
    facet({ slug: 'refillable', attributeId: 20, type: 'boolean' }),
    facet({ slug: 'tip', attributeId: 21, values: [value(210, 21), value(211, 21)] }),
    facet({ slug: 'length', attributeId: 22, type: 'number' }),
  ]

  test('countAttributeSelections ne compte que les sélections de ces attributs', ({ assert }) => {
    const count = countAttributeSelections(hidden, {
      attributeValueIds: [210, 999],
      attributeFlagIds: [20, 998],
      attributeRanges: [
        { slug: 'length', minValue: 10, maxValue: null },
        { slug: 'other', minValue: 1, maxValue: 2 },
      ],
    })

    assert.equal(count, 3)
  })

  test('countMoreFilters ajoute certifications et nouveautés, rangées sous le bloc', ({
    assert,
  }) => {
    const filters = {
      ...EMPTY_CATALOGUE_FILTERS,
      certificationIds: [1, 2],
      newOnly: true,
      // Filtres affichés d'emblée : non comptés.
      ecoOnly: true,
      supplierIds: [4],
      originZones: ['france' as const],
      attributeValueIds: [211],
    }

    assert.equal(countMoreFilters(filters, hidden), 4)
    assert.equal(countMoreFilters(EMPTY_CATALOGUE_FILTERS, hidden), 0)
  })

  test('countMoreFilters suit le registre : un filtre commun déplacé y est compté', ({
    assert,
  }) => {
    const registry = [{ key: 'supplier', visibility: 'more', attributeSlugs: [] }] as const
    const filters = { ...EMPTY_CATALOGUE_FILTERS, supplierIds: [4, 5], certificationIds: [1] }

    assert.equal(countMoreFilters(filters, [], registry), 2)
  })
})

test.group('Barre de filtres — seuils de quantité minimum', () => {
  const thresholds = [
    { value: 25, count: 3 },
    { value: 100, count: 8 },
  ]

  test('rend les seuils avec leurs compteurs', ({ assert }) => {
    assert.deepEqual(moqThresholdChoices(thresholds, null), thresholds)
    assert.deepEqual(moqThresholdChoices(thresholds, 100), thresholds)
  })

  test('ajoute le plafond posé hors liste, sans compteur, à sa place', ({ assert }) => {
    assert.deepEqual(moqThresholdChoices(thresholds, 60), [
      { value: 25, count: 3 },
      { value: 60, count: null },
      { value: 100, count: 8 },
    ])
  })
})

test.group('Barre de filtres — arbre des catégories', () => {
  const categories = [
    category(1, null, 'Écriture'),
    category(2, 1, 'Stylos'),
    category(3, 1, 'Crayons'),
    category(4, null, 'Textile'),
    category(5, 4, null),
    // Parent absent de la liste : traitée comme une racine.
    category(6, 99, 'Orpheline'),
  ]

  test('range les sous-catégories sous leur parent, dans l’ordre reçu', ({ assert }) => {
    const tree = buildCategoryTree({ categories, selectedId: null })

    assert.deepEqual(
      tree.map((branch) => [branch.label, branch.children.map((child) => child.label)]),
      [
        ['Écriture', ['Stylos', 'Crayons']],
        ['Textile', ['cat-5']],
        ['Orpheline', []],
      ]
    )
    assert.isTrue(tree.every((branch) => branch.count === null))
  })

  test('avec compteurs : affiche les compteurs et masque les catégories vides', ({ assert }) => {
    const tree = buildCategoryTree({
      categories,
      counts: { counts: { 1: 7, 2: 7 }, hasCounts: true },
      selectedId: null,
    })

    assert.deepEqual(tree, [
      { id: 1, label: 'Écriture', count: 7, children: [{ id: 2, label: 'Stylos', count: 7 }] },
    ])
  })

  test('la catégorie choisie et son parent restent visibles même vides', ({ assert }) => {
    const tree = buildCategoryTree({
      categories,
      counts: { counts: { 1: 7, 2: 7 }, hasCounts: true },
      selectedId: 5,
    })

    assert.deepEqual(
      tree.map((branch) => [branch.id, branch.count, branch.children.map((child) => child.id)]),
      [
        [1, 7, [2]],
        [4, 0, [5]],
      ]
    )
  })

  test('compteurs éteints (moteur indisponible) : tout s’affiche, sans compteur', ({ assert }) => {
    const tree = buildCategoryTree({
      categories,
      counts: { counts: {}, hasCounts: false },
      selectedId: null,
    })

    assert.lengthOf(tree, 3)
    assert.isNull(tree[0].count)
    assert.isNull(tree[0].children[0].count)
  })

  test('expandedCategoryId : la catégorie choisie, ou son parent', ({ assert }) => {
    assert.isNull(expandedCategoryId(categories, null))
    assert.equal(expandedCategoryId(categories, 1), 1)
    assert.equal(expandedCategoryId(categories, 3), 1)
    // Parent absent de la liste : la catégorie est sa propre racine.
    assert.equal(expandedCategoryId(categories, 6), 6)
    // Catégorie inconnue (lien périmé) : rien à déplier.
    assert.isNull(expandedCategoryId(categories, 404))
  })
})

test.group('Barre de filtres — intervalle libre', () => {
  test('normalizeBounds : une saisie invalide ouvre la borne', ({ assert }) => {
    assert.deepEqual(normalizeBounds(null, null), { min: null, max: null })
    assert.deepEqual(normalizeBounds(Number.NaN, 5), { min: null, max: 5 })
    assert.deepEqual(normalizeBounds(2, Number.POSITIVE_INFINITY), { min: 2, max: null })
    assert.deepEqual(normalizeBounds(0, 5), { min: 0, max: 5 })
  })

  test('normalizeBounds : un minimum supérieur au maximum les échange', ({ assert }) => {
    assert.deepEqual(normalizeBounds(9, 3), { min: 3, max: 9 })
    assert.deepEqual(normalizeBounds(3, 3), { min: 3, max: 3 })
  })

  test('attributeBounds : l’intervalle posé sur l’attribut, sinon ouvert', ({ assert }) => {
    const ranges = [
      { slug: 'length', minValue: 10, maxValue: null },
      { slug: 'width', minValue: null, maxValue: 4 },
    ]

    assert.deepEqual(attributeBounds(ranges, 'width'), { min: null, max: 4 })
    assert.deepEqual(attributeBounds(ranges, 'height'), { min: null, max: null })
  })

  test('withAttributeBounds : un seul intervalle par attribut, les autres intacts', ({
    assert,
  }) => {
    const ranges = [
      { slug: 'length', minValue: 10, maxValue: null },
      { slug: 'width', minValue: null, maxValue: 4 },
    ]

    assert.deepEqual(withAttributeBounds(ranges, 'length', { min: 5, max: 20 }), [
      { slug: 'width', minValue: null, maxValue: 4 },
      { slug: 'length', minValue: 5, maxValue: 20 },
    ])
    // L'original n'est pas muté.
    assert.lengthOf(ranges, 2)
  })

  test('withAttributeBounds : deux bornes ouvertes retirent l’intervalle', ({ assert }) => {
    const ranges = [{ slug: 'length', minValue: 10, maxValue: null }]

    assert.deepEqual(withAttributeBounds(ranges, 'length', { min: null, max: null }), [])
  })
})
