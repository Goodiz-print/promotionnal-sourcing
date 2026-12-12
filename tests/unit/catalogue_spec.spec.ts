import { test } from '@japa/runner'
import { CATEGORY_TREE } from '#database/data/catalogue/categories'
import { FACET_ATTRIBUTES } from '#database/data/catalogue/category_attributes'
import { COLOR_FAMILIES, COLOR_SHADES } from '#database/data/catalogue/colors'
import { MATERIALS } from '#database/data/catalogue/materials'
import { SPEC_DECISIONS } from '#database/data/catalogue/spec/decisions'
import { baseReferential, wantedReferential } from '#database/data/catalogue/spec/referential'
import { loadSpecSnapshot } from '#database/data/catalogue/spec/snapshots'
import {
  buildWantedReferential,
  findMaterialSlug,
  isSpecMaterialField,
  isSpecRowInScope,
  parseSpecNumber,
  parseSpecRanges,
  resolveSpecCategorySlug,
  sharedSpecSlug,
  slugifySpecLabel,
  specAttributeSlug,
  specAttributeType,
  splitSpecValues,
  toSpecFieldRow,
  toSpecFilterRow,
} from '#shared/helpers/catalogue_spec'
import type {
  Referential,
  SpecDecisions,
  SpecFieldRow,
  SpecFilterRow,
} from '#shared/types/catalogue_spec'

const CATEGORIES = [
  { slug: 'boissons', parentSlug: null, name: 'Boissons' },
  { slug: 'boissons-mugs', parentSlug: 'boissons', name: 'Mugs' },
  { slug: 'boissons-gourdes', parentSlug: 'boissons', name: 'Gourdes' },
]

const DECISIONS: SpecDecisions = {
  materialLabels: ['Matière'],
  materialSynonyms: { '100 % coton': 'cotton', 'Lin': null },
  labelAliases: { 'Isotherme (double paroi)': 'Isotherme' },
  sharedListLabels: ['Genre'],
  sharedSlugs: { 'Isotherme': 'insulated', 'Contenance|ml': 'bottle-capacity', 'Tailles': 'size' },
  categorySlugs: { 'boissons-gourdes|Bouchon': 'bottle-cap' },
  fixedAttributes: {
    size: {
      slug: 'size',
      name: 'Tailles',
      isMultiple: true,
      values: [
        { slug: 's', label: 'S' },
        { slug: '2xl', label: '2XL', synonyms: ['XXL'] },
      ],
      valueAliases: {},
    },
  },
  variantAxisSlugs: ['size'],
}

function field(overrides: Partial<SpecFieldRow> = {}): SpecFieldRow {
  return {
    row: 5,
    categoryName: 'Boissons',
    subcategoryName: 'Mugs',
    label: 'Forme',
    type: 'liste',
    unit: null,
    values: ['Ronde', 'Carrée'],
    isRequired: false,
    isFilter: false,
    status: null,
    ...overrides,
  }
}

function filter(overrides: Partial<SpecFilterRow> = {}): SpecFilterRow {
  return {
    row: 5,
    categoryName: 'Boissons',
    subcategoryName: 'Mugs',
    order: 1,
    label: 'Forme',
    type: 'liste',
    unit: null,
    isDefaultVisible: true,
    ranges: [],
    status: null,
    ...overrides,
  }
}

const EMPTY: Referential = { attributes: [], links: [] }

function build(fields: SpecFieldRow[], filters: SpecFilterRow[] = [], base: Referential = EMPTY) {
  return buildWantedReferential({
    base,
    fields,
    filters,
    categories: CATEGORIES,
    decisions: DECISIONS,
    scope: 'all',
  })
}

test.group('catalogue_spec — lecture des cellules', () => {
  test('splitSpecValues découpe sur « · » et ignore les vides', ({ assert }) => {
    assert.deepEqual(splitSpecValues('Bille · Roller ·  · Gel '), ['Bille', 'Roller', 'Gel'])
    assert.deepEqual(splitSpecValues(null), [])
    assert.deepEqual(splitSpecValues(12), ['12'])
  })

  test('parseSpecNumber lit les nombres à la française', ({ assert }) => {
    assert.equal(parseSpecNumber('5 000'), 5000)
    assert.equal(parseSpecNumber('10 000'), 10000)
    assert.equal(parseSpecNumber('1,5'), 1.5)
    assert.isNull(parseSpecNumber('beaucoup'))
    assert.isNull(parseSpecNumber(''))
  })

  test('parseSpecRanges lit les tranches annoncées par le commentaire', ({ assert }) => {
    assert.deepEqual(parseSpecRanges('Filtre par tranches : < 400 · 400-600 · > 900'), [
      { minValue: null, maxValue: 400 },
      { minValue: 400, maxValue: 600 },
      { minValue: 900, maxValue: null },
    ])
    assert.deepEqual(parseSpecRanges('Filtre par tranches : < 5 000 · 5 000-10 000'), [
      { minValue: null, maxValue: 5000 },
      { minValue: 5000, maxValue: 10000 },
    ])
  })

  test('parseSpecRanges ne rend rien sans annonce ou si une tranche est illisible', ({
    assert,
  }) => {
    assert.deepEqual(parseSpecRanges(null), [])
    assert.deepEqual(parseSpecRanges('Sets de crayons de couleur'), [])
    assert.deepEqual(parseSpecRanges('#NAME?'), [])
    assert.deepEqual(parseSpecRanges('Filtre par tranches : < 400 · environ 600'), [])
  })

  test('slugifySpecLabel dérive un slug du libellé français', ({ assert }) => {
    assert.equal(slugifySpecLabel('Âge minimum'), 'age-minimum')
    assert.equal(slugifySpecLabel('Œillets de ventilation'), 'oeillets-de-ventilation')
    assert.equal(slugifySpecLabel('Sport (pop-up)'), 'sport-pop-up')
    assert.equal(slugifySpecLabel('13"'), '13')
  })

  test('sharedSpecSlug ajoute l’unité, sauf si le libellé la porte déjà', ({ assert }) => {
    assert.equal(sharedSpecSlug('Contenance', 'L'), 'contenance-l')
    assert.equal(sharedSpecSlug('Nombre de pages', 'pages'), 'nombre-de-pages')
    assert.equal(sharedSpecSlug('Pliable', null), 'pliable')
  })

  test('specAttributeType traduit les cinq types du classeur', ({ assert }) => {
    assert.equal(specAttributeType('liste'), 'enum')
    assert.equal(specAttributeType('liste multiple'), 'enum')
    assert.equal(specAttributeType('oui/non'), 'boolean')
    assert.equal(specAttributeType('nombre'), 'number')
    assert.equal(specAttributeType('texte'), 'string')
  })

  test('toSpecFieldRow et toSpecFilterRow typent une ligne d’instantané', ({ assert }) => {
    const common = { 'row': 7, 'Catégorie (niveau 1)': 'Boissons', 'Unité': 'ml', 'Statut': null }
    const fieldRow = toSpecFieldRow({
      ...common,
      'Sous-catégorie (niveau 2)': 'Mugs',
      'Champ': 'Contenance',
      'Type': 'nombre',
      'Valeurs possibles': null,
      'Obligatoire pour publication': 'Oui',
      'Sert de filtre': 'Non',
    })
    const filterRow = toSpecFilterRow({
      ...common,
      'Sous-catégorie (niveau 2)': 'Mugs',
      'Ordre': 2,
      'Filtre': 'Contenance',
      'Type': 'nombre',
      'Affiché par défaut': 'Sous « plus de filtres »',
      'Commentaire': 'Filtre par tranches : < 300 · > 300',
    })

    assert.deepEqual(
      fieldRow,
      field({
        row: 7,
        label: 'Contenance',
        type: 'nombre',
        unit: 'ml',
        values: [],
        isRequired: true,
      })
    )
    assert.equal(filterRow.order, 2)
    assert.isFalse(filterRow.isDefaultVisible)
    assert.lengthOf(filterRow.ranges, 2)
  })

  test('isSpecRowInScope : « Validé » en reviewed, tout sauf « Supprimer » en all', ({
    assert,
  }) => {
    assert.isTrue(isSpecRowInScope('Validé', 'reviewed'))
    assert.isFalse(isSpecRowInScope(null, 'reviewed'))
    assert.isFalse(isSpecRowInScope('À revoir', 'reviewed'))
    assert.isTrue(isSpecRowInScope(null, 'all'))
    assert.isTrue(isSpecRowInScope('À revoir', 'all'))
    assert.isFalse(isSpecRowInScope('Supprimer', 'all'))
  })

  test('resolveSpecCategorySlug retrouve la sous-catégorie par ses deux noms', ({ assert }) => {
    const names = { categoryName: 'Boissons', subcategoryName: 'Mugs' }
    assert.equal(resolveSpecCategorySlug(CATEGORIES, names), 'boissons-mugs')
    assert.isNull(resolveSpecCategorySlug(CATEGORIES, { ...names, subcategoryName: 'Bols' }))
    assert.isNull(resolveSpecCategorySlug(CATEGORIES, { ...names, categoryName: 'Textile' }))
  })
})

test.group('catalogue_spec — identité des attributs', () => {
  test('une liste est propre à sa sous-catégorie', ({ assert }) => {
    assert.equal(specAttributeSlug(field(), 'boissons-mugs', DECISIONS), 'boissons-mugs-forme')
  })

  test('un oui/non, un nombre et un texte sont partagés par libellé et unité', ({ assert }) => {
    const flag = field({ label: 'Pliable', type: 'oui/non' })
    const litres = field({ label: 'Contenance', type: 'nombre', unit: 'L' })
    assert.equal(specAttributeSlug(flag, 'boissons-mugs', DECISIONS), 'pliable')
    assert.equal(specAttributeSlug(litres, 'boissons-mugs', DECISIONS), 'contenance-l')
  })

  test('les identités imposées priment : slug existant, alias, liste partagée', ({ assert }) => {
    const millilitres = field({ label: 'Contenance', type: 'nombre', unit: 'ml' })
    const alias = field({ label: 'Isotherme (double paroi)', type: 'oui/non' })
    const cap = field({ label: 'Bouchon' })
    const gender = field({ label: 'Genre' })
    assert.equal(specAttributeSlug(millilitres, 'boissons-mugs', DECISIONS), 'bottle-capacity')
    assert.equal(specAttributeSlug(alias, 'boissons-mugs', DECISIONS), 'insulated')
    assert.equal(specAttributeSlug(cap, 'boissons-gourdes', DECISIONS), 'bottle-cap')
    assert.equal(specAttributeSlug(cap, 'boissons-mugs', DECISIONS), 'boissons-mugs-bouchon')
    assert.equal(specAttributeSlug(gender, 'boissons-mugs', DECISIONS), 'genre')
  })

  test('« Matière » désigne la liste fermée, pas un attribut neuf', ({ assert }) => {
    const material = field({ label: 'Matière' })
    assert.isTrue(isSpecMaterialField(material, DECISIONS))
    assert.isFalse(isSpecMaterialField(field({ label: 'Matière', type: 'texte' }), DECISIONS))
    assert.equal(specAttributeSlug(material, 'boissons-mugs', DECISIONS), 'material')
  })
})

test.group('catalogue_spec — référentiel voulu', () => {
  test('un filtre de liste donne un attribut, ses valeurs ordonnées et un lien', ({ assert }) => {
    const wanted = build([field({ isFilter: true, isRequired: true })], [filter({ order: 3 })])

    assert.deepEqual(wanted.attributes, [
      {
        slug: 'boissons-mugs-forme',
        type: 'enum',
        names: { fr: 'Forme' },
        unit: null,
        isFilterable: true,
        isMultiple: false,
        filterMode: 'any',
        isVariantAxis: false,
        managedBy: 'spec',
        values: [
          {
            slug: 'ronde',
            labels: { fr: 'Ronde' },
            position: 0,
            synonyms: [],
            hex: null,
            parentKey: null,
            managedBy: 'spec',
          },
          {
            slug: 'carree',
            labels: { fr: 'Carrée' },
            position: 1,
            synonyms: [],
            hex: null,
            parentKey: null,
            managedBy: 'spec',
          },
        ],
      },
    ])
    assert.deepEqual(wanted.links, [
      {
        categorySlug: 'boissons-mugs',
        attributeSlug: 'boissons-mugs-forme',
        isRequiredForPublication: true,
        isFilter: true,
        isDefaultVisible: true,
        position: 12,
        ranges: [],
        managedBy: 'spec',
      },
    ])
  })

  test('un champ de fiche non filtre se range après les filtres, dans l’ordre du classeur', ({
    assert,
  }) => {
    const wanted = build([
      field({ label: 'Pliable', type: 'oui/non', values: [] }),
      field({ label: 'Empilable', type: 'oui/non', values: [] }),
    ])

    assert.deepEqual(
      wanted.links.map((link) => [link.attributeSlug, link.isFilter, link.position]),
      [
        ['pliable', false, 100],
        ['empilable', false, 101],
      ]
    )
    assert.isFalse(wanted.attributes[0].isFilterable)
  })

  test('une liste multiple se filtre en ET ; un texte coché filtre reste un champ de fiche', ({
    assert,
  }) => {
    const ports = field({ label: 'Ports', type: 'liste multiple', isFilter: true })
    const size = field({
      label: 'Dimensions',
      type: 'texte',
      unit: 'cm',
      values: [],
      isFilter: true,
    })
    const wanted = build(
      [ports, size],
      [filter({ label: 'Ports' }), filter({ label: 'Dimensions', order: 2 })]
    )

    const [portsAttribute, sizeAttribute] = wanted.attributes
    assert.isTrue(portsAttribute.isMultiple)
    assert.equal(portsAttribute.filterMode, 'all')
    assert.equal(sizeAttribute.type, 'string')
    assert.isFalse(sizeAttribute.isFilterable)
    assert.isFalse(wanted.links[1].isFilter)
    assert.equal(wanted.links[1].position, 101)
  })

  test('un nombre partagé garde un seul attribut et des tranches par sous-catégorie', ({
    assert,
  }) => {
    const capacity = { label: 'Contenance', type: 'nombre' as const, unit: 'ml', values: [] }
    const ranges = [{ minValue: null, maxValue: 400 }]
    const wanted = build(
      [
        field({ ...capacity, isFilter: true }),
        field({ ...capacity, isFilter: true, subcategoryName: 'Gourdes' }),
      ],
      [
        filter({ ...capacity, values: undefined } as Partial<SpecFilterRow>),
        filter({ label: 'Contenance', subcategoryName: 'Gourdes', ranges }),
      ]
    )

    assert.deepEqual(
      wanted.attributes.map((attribute) => attribute.slug),
      ['bottle-capacity']
    )
    assert.deepEqual(
      wanted.links.map((link) => [link.categorySlug, link.ranges.length]),
      [
        ['boissons-mugs', 0],
        ['boissons-gourdes', 1],
      ]
    )
  })

  test('une liste partagée réunit les valeurs des lignes, sans doublon', ({ assert }) => {
    const wanted = build([
      field({ label: 'Genre', values: ['Homme', 'Femme'] }),
      field({ label: 'Genre', values: ['Femme', 'Enfant'], subcategoryName: 'Gourdes' }),
    ])

    assert.deepEqual(
      wanted.attributes[0].values.map((value) => value.slug),
      ['homme', 'femme', 'enfant']
    )
    assert.lengthOf(wanted.links, 2)
  })

  test('un attribut à valeurs imposées ignore la liste de la ligne', ({ assert }) => {
    const wanted = build([field({ label: 'Tailles', type: 'liste multiple', values: ['S', 'XL'] })])

    const [size] = wanted.attributes
    assert.equal(size.slug, 'size')
    assert.isTrue(size.isVariantAxis)
    assert.deepEqual(
      size.values.map((value) => [value.slug, value.synonyms]),
      [
        ['s', []],
        ['2xl', ['XXL']],
      ]
    )
  })

  test('une valeur déjà connue garde son slug ; aucune valeur connue ne disparaît', ({
    assert,
  }) => {
    const known = build([field({ label: 'Bouchon', subcategoryName: 'Gourdes', values: [] })])
    const base: Referential = {
      attributes: [
        {
          ...known.attributes[0],
          names: { fr: 'Type de bouchon', en: 'Cap' },
          values: [
            { ...build([field()]).attributes[0].values[0], slug: 'screw', labels: { fr: 'À vis' } },
            { ...build([field()]).attributes[0].values[0], slug: 'old', labels: { fr: 'Ancien' } },
          ],
        },
      ],
      links: [],
    }

    const wanted = build(
      [field({ label: 'Bouchon', subcategoryName: 'Gourdes', values: ['Paille', 'À vis'] })],
      [],
      base
    )

    assert.deepEqual(
      wanted.attributes[0].values.map((value) => [value.slug, value.position]),
      [
        ['paille', 0],
        ['screw', 1],
        ['old', 2],
      ]
    )
    assert.deepEqual(wanted.attributes[0].names, { fr: 'Bouchon', en: 'Cap' })
  })

  test('« Matière » rattache la liste fermée et lui ajoute les seuls synonymes sûrs', ({
    assert,
  }) => {
    const cotton = { ...build([field()]).attributes[0].values[0], slug: 'cotton' }
    const base: Referential = {
      attributes: [
        {
          ...build([field()]).attributes[0],
          slug: 'material',
          values: [{ ...cotton, labels: { fr: 'Coton' }, synonyms: ['cotton'] }],
        },
      ],
      links: [],
    }

    const wanted = build(
      [field({ label: 'Matière', values: ['Coton', '100 % coton', 'Lin'], isFilter: true })],
      [filter({ label: 'Matière' })],
      base
    )

    assert.lengthOf(wanted.attributes, 1)
    assert.deepEqual(wanted.attributes[0].values[0].synonyms, ['cotton', '100 % coton'])
    assert.lengthOf(wanted.attributes[0].values, 1)
    assert.deepEqual(
      wanted.links.map((link) => [link.categorySlug, link.attributeSlug, link.isFilter]),
      [['boissons-mugs', 'material', true]]
    )
    assert.equal(findMaterialSlug(wanted.attributes[0], 'COTON', DECISIONS), 'cotton')
    assert.isNull(findMaterialSlug(wanted.attributes[0], 'Lin', DECISIONS))
  })

  test('la portée écarte les lignes non retenues ; une sous-catégorie inconnue est ignorée', ({
    assert,
  }) => {
    const input = {
      base: EMPTY,
      fields: [
        field({ status: 'Validé', isFilter: true }),
        field({ label: 'Pliable', type: 'oui/non' as const, values: [] }),
        field({ label: 'Anse', status: 'Supprimer' }),
        field({ label: 'Couvercle', subcategoryName: 'Bols' }),
      ],
      filters: [filter()],
      categories: CATEGORIES,
      decisions: DECISIONS,
    }

    const reviewed = buildWantedReferential({ ...input, scope: 'reviewed' })
    const all = buildWantedReferential({ ...input, scope: 'all' })

    assert.deepEqual(
      reviewed.attributes.map((attribute) => attribute.slug),
      ['boissons-mugs-forme']
    )
    // La ligne de filtre n'est pas « Validé » : le champ est retenu, pas encore le filtre.
    assert.isFalse(reviewed.links[0].isFilter)
    assert.deepEqual(
      all.attributes.map((attribute) => attribute.slug),
      ['boissons-mugs-forme', 'pliable']
    )
    assert.isTrue(all.links[0].isFilter)
  })
})

test.group('catalogue_spec — couverture des classeurs', () => {
  const fields = loadSpecSnapshot('category_fields').rows.map(toSpecFieldRow)
  const filters = loadSpecSnapshot('category_filters').rows.map(toSpecFilterRow)
  const all = wantedReferential('all')
  const base = baseReferential()
  const baseLinkKeys = new Set(base.links.map((l) => `${l.categorySlug}/${l.attributeSlug}`))
  const specLinks = all.links.filter(
    (link) =>
      !baseLinkKeys.has(`${link.categorySlug}/${link.attributeSlug}`) ||
      CATEGORY_TREE.some((c) => c.slug === link.categorySlug && c.parentSlug !== null)
  )

  test('les instantanés portent les 295 champs, 158 filtres et 85 obligatoires', ({ assert }) => {
    assert.lengthOf(fields, 295)
    assert.lengthOf(filters, 158)
    assert.lengthOf(
      fields.filter((row) => row.isFilter),
      158
    )
    assert.lengthOf(
      fields.filter((row) => row.isRequired),
      85
    )
    assert.lengthOf(loadSpecSnapshot('common_filters').rows, 12)
  })

  test('les listes fermées des classeurs ont la taille des listes de l’application', ({
    assert,
  }) => {
    assert.lengthOf(loadSpecSnapshot('color_families').rows, COLOR_FAMILIES.length)
    assert.lengthOf(loadSpecSnapshot('color_shades').rows, COLOR_SHADES.length)
    assert.lengthOf(loadSpecSnapshot('materials').rows, MATERIALS.length)
  })

  test('chacune des 45 sous-catégories du classeur est retrouvée dans l’arbre', ({ assert }) => {
    const slugs = new Set(fields.map((row) => resolveSpecCategorySlug(CATEGORY_TREE, row)))

    assert.isFalse(slugs.has(null))
    assert.equal(slugs.size, 45)
    assert.deepEqual(
      [...slugs].sort(),
      CATEGORY_TREE.filter((category) => category.parentSlug !== null)
        .map((category) => category.slug)
        .sort()
    )
  })

  test('chaque filtre du classeur a son champ, et chaque champ son lien', ({ assert }) => {
    const fieldKeys = new Set(
      fields
        .filter((row) => row.isFilter)
        .map((row) => [row.subcategoryName, row.label, row.type, row.unit].join('|'))
    )
    const orphans = filters.filter(
      (row) => !fieldKeys.has([row.subcategoryName, row.label, row.type, row.unit].join('|'))
    )

    assert.deepEqual(orphans, [])
    assert.lengthOf(specLinks, 295)
    assert.lengthOf(
      specLinks.filter((link) => link.isRequiredForPublication),
      85
    )
  })

  test('158 lignes filtre : 155 liens filtre, les 3 « Dimensions » en texte restent des champs', ({
    assert,
  }) => {
    const textFilters = filters.filter((row) => row.type === 'texte')

    assert.deepEqual([...new Set(textFilters.map((row) => row.label))], ['Dimensions'])
    assert.lengthOf(textFilters, 3)
    assert.lengthOf(
      specLinks.filter((link) => link.isFilter),
      155
    )
    assert.lengthOf(
      specLinks.filter((link) => link.isFilter && !link.isDefaultVisible),
      23
    )
  })

  test('aucun slug en double, ni d’attribut ni de valeur dans un attribut', ({ assert }) => {
    const duplicates = <T>(items: T[]) => items.filter((item, i) => items.indexOf(item) !== i)
    const slugs = all.attributes.map((attribute) => attribute.slug)
    const valueSlugs = all.attributes.flatMap((attribute) =>
      duplicates(attribute.values.map((value) => value.slug)).map((s) => `${attribute.slug}/${s}`)
    )

    assert.deepEqual(duplicates(slugs), [])
    assert.deepEqual(valueSlugs, [])
    assert.isTrue(
      slugs.every((slug) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) && slug.length <= 255)
    )
    assert.isTrue(
      all.attributes.every((a) => a.values.every((v) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.slug)))
    )
  })

  test('aucun slug existant n’est renommé ni supprimé, valeurs comprises', ({ assert }) => {
    const wantedBySlug = new Map(all.attributes.map((attribute) => [attribute.slug, attribute]))
    const missing = base.attributes.flatMap((attribute) => {
      const wanted = wantedBySlug.get(attribute.slug)
      if (!wanted) return [attribute.slug]
      const slugs = wanted.values.map((value) => value.slug)
      return attribute.values
        .filter((value) => !slugs.includes(value.slug))
        .map((value) => `${attribute.slug}/${value.slug}`)
    })

    assert.deepEqual(missing, [])
    assert.lengthOf(base.attributes, 3 + FACET_ATTRIBUTES.length)
  })

  test('chaque attribut déjà en base est repris par une ligne du classeur, sans valeur en trop', ({
    assert,
  }) => {
    const wantedBySlug = new Map(all.attributes.map((attribute) => [attribute.slug, attribute]))
    const drift = FACET_ATTRIBUTES.filter((seed) => {
      const wanted = wantedBySlug.get(seed.slug)
      const linked = specLinks.some((link) => link.attributeSlug === seed.slug)
      return !linked || wanted?.values.length !== (seed.values ?? []).length
    })

    assert.deepEqual(
      drift.map((seed) => seed.slug),
      []
    )
  })

  test('l’identité suit les décisions : taille commune, contenance, grammage, matière', ({
    assert,
  }) => {
    const linksOf = (slug: string) => specLinks.filter((link) => link.attributeSlug === slug)
    const size = all.attributes.find((attribute) => attribute.slug === 'size')

    assert.lengthOf(linksOf('size'), 5)
    assert.deepEqual(
      size?.values.map((value) => value.slug),
      ['xxs', 'xs', 's', 'm', 'l', 'xl', '2xl', '3xl', '4xl', '5xl', 'kids']
    )
    assert.equal(size?.filterMode, 'all')
    assert.lengthOf(linksOf('bottle-capacity'), 5)
    assert.lengthOf(linksOf('cap-weight'), 9)
    assert.lengthOf(linksOf('insulated'), 4)
    assert.lengthOf(linksOf('taille-couvre-chef'), 3)
    assert.lengthOf(linksOf('material'), 37)
    assert.lengthOf(
      linksOf('material').filter((link) => link.isFilter),
      22
    )
    assert.lengthOf(
      all.attributes.filter((a) => a.names.fr === 'Type'),
      32
    )
  })

  test('chaque libellé de matière du classeur est rattaché ou déclaré en attente', ({ assert }) => {
    const material = base.attributes.find((attribute) => attribute.slug === 'material')!
    const labels = [
      ...new Set(
        fields.filter((row) => isSpecMaterialField(row, SPEC_DECISIONS)).flatMap((r) => r.values)
      ),
    ]
    const undecided = labels.filter(
      (label) =>
        findMaterialSlug(material, label, SPEC_DECISIONS) === null &&
        !(label in SPEC_DECISIONS.materialSynonyms)
    )
    const slugs = material.values.map((value) => value.slug)
    const unknownTargets = Object.values(SPEC_DECISIONS.materialSynonyms).filter(
      (slug) => slug !== null && !slugs.includes(slug)
    )

    assert.lengthOf(labels, 66)
    assert.deepEqual(undecided, [])
    assert.deepEqual(unknownTargets, [])
  })

  test('la portée reviewed : référentiel d’aujourd’hui + « Tailles disponibles » validées', ({
    assert,
  }) => {
    const reviewed = wantedReferential('reviewed')
    const added = (slug: string) => reviewed.links.filter((link) => link.attributeSlug === slug)

    // Seules lignes « Validé » des classeurs : les 5 « Tailles disponibles » du textile.
    assert.deepEqual(
      reviewed.attributes.filter((attribute) => attribute.slug !== 'size'),
      base.attributes
    )
    assert.sameMembers(
      added('size').map((link) => link.categorySlug),
      [
        'textile-t-shirts',
        'textile-polos',
        'textile-sweats-et-hoodies',
        'textile-vestes-softshells-polaires',
        'textile-vetements-de-travail-et-haute-visibilite',
      ]
    )
    assert.isTrue(added('size').every((link) => link.isFilter))
    assert.deepEqual(
      reviewed.attributes.find((attribute) => attribute.slug === 'size'),
      all.attributes.find((attribute) => attribute.slug === 'size')
    )
    assert.lengthOf(base.links, 18)
    assert.lengthOf(reviewed.links, 18 + 5)
  })

  test('ordre de grandeur : environ 110 attributs de filtre, 200 en tout', ({ assert }) => {
    const filterSlugs = new Set(specLinks.filter((l) => l.isFilter).map((l) => l.attributeSlug))

    assert.equal(all.attributes.length, 212)
    assert.equal(filterSlugs.size, 106)
  })
})
