import AttributeValue from '#models/attribute_value'
import ProductAttribute from '#models/product_attribute'
import Supplier from '#models/supplier'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { AttributeValueFactory } from '#database/factories/attribute_value_factory'
import { CategoryFactory } from '#database/factories/category_factory'
import { ProductFactory } from '#database/factories/product_factory'
import { sequentially } from '#shared/helpers/async'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import type { OriginZone, ProductDirectoryFilters } from '#shared/types/product'

/**
 * Petit catalogue dédié à la sémantique des filtres (ADR 0009), posé sur le seed
 * `full` (fournisseur publié EuroGoods, couleurs du référentiel) :
 *
 * | produit | catégorie | matière | marquage (ET) | couleur            | oui / non | zone   |
 * | ------- | --------- | ------- | ------------- | ------------------ | --------- | ------ |
 * | `a`     | parent    | m1      | t1 + t2       | bleu (famille)     | oui       | france |
 * | `b`     | enfant    | m2      | t1            | marine (nuance)    | —         | europe |
 * | `c`     | autre     | m2      | t2            | rouge (famille)    | non       | other  |
 * | `d`     | enfant    | —       | —             | —                  | —         | —      |
 *
 * Chaque cas (`FILTER_CASES`) donne des filtres et les produits attendus : la
 * spec PostgreSQL les vérifie, la spec de parité compare le moteur à PostgreSQL.
 */
export interface FilterFixtures {
  products: Record<'a' | 'b' | 'c' | 'd', number>
  categories: { parent: number; child: number; other: number }
  material: { slug: string; m1: number; m2: number }
  marking: { slug: string; t1: number; t2: number }
  flag: { id: number; slug: string }
  colors: { blue: number; red: number; navy: number }
}

export interface FilterCase {
  title: string
  filters: (fixtures: FilterFixtures) => Partial<ProductDirectoryFilters>
  expected: (keyof FilterFixtures['products'])[]
}

/**
 * Pays d'origine de chaque zone : `origin_zone` est une colonne dérivée du pays,
 * recalée à chaque indexation. La fixture pose donc le pays et la zone ensemble.
 */
const ZONE_COUNTRIES: Record<OriginZone, string> = { france: 'FR', europe: 'DE', other: 'CN' }

interface ProductSpec {
  categoryId: number
  originZone: OriginZone | null
  valueIds: number[]
  flag: boolean | null
}

async function seededColors(): Promise<FilterFixtures['colors']> {
  const [blue, red, navy] = [
    await AttributeValue.findByOrFail('slug', 'blue'),
    await AttributeValue.findByOrFail('slug', 'red'),
    await AttributeValue.findByOrFail('slug', 'bleu-marine'),
  ]
  return { blue: blue.id, red: red.id, navy: navy.id }
}

/** Lignes d'attribut d'un produit, écrites l'une après l'autre. */
async function describe(
  productId: number,
  spec: ProductSpec,
  flagAttributeId: number
): Promise<void> {
  const values = await AttributeValue.query().whereIn('id', spec.valueIds)
  await sequentially(values, (value) =>
    ProductAttribute.create({
      productId,
      attributeId: value.attributeId,
      attributeValueId: value.id,
    })
  )
  if (spec.flag === null) return
  await ProductAttribute.create({
    productId,
    attributeId: flagAttributeId,
    valueBoolean: spec.flag,
  })
}

async function referential() {
  const material = await AttributeFactory.create()
  const marking = await AttributeFactory.apply('multipleAll').create()
  const flag = await AttributeFactory.apply('boolean').create()
  const [m1, m2] = [
    await AttributeValueFactory.merge({ attributeId: material.id }).create(),
    await AttributeValueFactory.merge({ attributeId: material.id }).create(),
  ]
  const [t1, t2] = [
    await AttributeValueFactory.merge({ attributeId: marking.id }).create(),
    await AttributeValueFactory.merge({ attributeId: marking.id }).create(),
  ]
  return {
    material: { slug: material.slug, m1: m1.id, m2: m2.id },
    marking: { slug: marking.slug, t1: t1.id, t2: t2.id },
    flag: { id: flag.id, slug: flag.slug },
  }
}

async function categories(): Promise<FilterFixtures['categories']> {
  const parent = await CategoryFactory.create()
  const child = await CategoryFactory.merge({ parentId: parent.id }).create()
  const other = await CategoryFactory.create()
  return { parent: parent.id, child: child.id, other: other.id }
}

/** Crée le catalogue décrit ci-dessus. Écritures séquentielles. */
export async function createFilterFixtures(): Promise<FilterFixtures> {
  const supplier = await Supplier.findByOrFail('slug', 'eurogoods')
  const [colors, attributes, tree] = [await seededColors(), await referential(), await categories()]
  const { material, marking, flag } = attributes
  const specs: Record<keyof FilterFixtures['products'], ProductSpec> = {
    a: {
      categoryId: tree.parent,
      originZone: 'france',
      valueIds: [material.m1, marking.t1, marking.t2, colors.blue],
      flag: true,
    },
    b: {
      categoryId: tree.child,
      originZone: 'europe',
      valueIds: [material.m2, marking.t1, colors.navy],
      flag: null,
    },
    c: {
      categoryId: tree.other,
      originZone: 'other',
      valueIds: [material.m2, marking.t2, colors.red],
      flag: false,
    },
    d: { categoryId: tree.child, originZone: null, valueIds: [], flag: null },
  }

  const keys = Object.keys(specs) as (keyof typeof specs)[]
  const ids = await sequentially(keys, async (key) => {
    const { categoryId, originZone } = specs[key]
    const product = await ProductFactory.merge({
      supplierId: supplier.id,
      categoryId,
      originZone,
      originCountry: originZone ? ZONE_COUNTRIES[originZone] : null,
    }).create()
    await describe(product.id, specs[key], flag.id)
    return product.id
  })
  const products = Object.fromEntries(keys.map((key, index) => [key, ids[index]])) as Record<
    keyof typeof specs,
    number
  >
  return { products, categories: tree, material, marking, flag, colors }
}

/** Filtres complets d'un cas, à partir de ses filtres partiels. */
export function caseFilters(entry: FilterCase, fixtures: FilterFixtures): ProductDirectoryFilters {
  return { ...EMPTY_CATALOGUE_FILTERS, ...entry.filters(fixtures) }
}

/** Sémantique attendue des filtres : OU dans un filtre, ET entre filtres. */
export const FILTER_CASES: FilterCase[] = [
  {
    title: 'OU dans un filtre : deux valeurs du même attribut donnent l’union',
    filters: ({ material }) => ({ attributeValueIds: [material.m1, material.m2] }),
    expected: ['a', 'b', 'c'],
  },
  {
    title: 'une seule valeur d’un attribut',
    filters: ({ material }) => ({ attributeValueIds: [material.m1] }),
    expected: ['a'],
  },
  {
    title: 'ET entre filtres : matière et marquage',
    filters: ({ material, marking }) => ({ attributeValueIds: [material.m2, marking.t2] }),
    expected: ['c'],
  },
  {
    title: 'liste en ET : toutes les valeurs cochées sont exigées',
    filters: ({ marking }) => ({ attributeValueIds: [marking.t1, marking.t2] }),
    expected: ['a'],
  },
  {
    title: 'liste en ET : une seule valeur cochée',
    filters: ({ marking }) => ({ attributeValueIds: [marking.t1] }),
    expected: ['a', 'b'],
  },
  {
    title: 'famille de couleur : inclut les produits qui ne portent qu’une de ses nuances',
    filters: ({ colors }) => ({ attributeValueIds: [colors.blue] }),
    expected: ['a', 'b'],
  },
  {
    title: 'nuance de couleur : elle seule',
    filters: ({ colors }) => ({ attributeValueIds: [colors.navy] }),
    expected: ['b'],
  },
  {
    title: 'famille et nuance cochées : un seul groupe en OU',
    filters: ({ colors }) => ({ attributeValueIds: [colors.red, colors.navy] }),
    expected: ['b', 'c'],
  },
  {
    title: 'couleur et matière : ET entre les deux filtres',
    filters: ({ colors, material }) => ({ attributeValueIds: [colors.blue, material.m2] }),
    expected: ['b'],
  },
  {
    title: 'oui / non coché : seuls les « oui »',
    filters: ({ flag }) => ({ attributeFlagIds: [flag.id] }),
    expected: ['a'],
  },
  {
    title: 'provenance Europe : inclut la France',
    filters: () => ({ originZones: ['europe'] }),
    expected: ['a', 'b'],
  },
  {
    title: 'provenance France : elle seule',
    filters: () => ({ originZones: ['france'] }),
    expected: ['a'],
  },
  {
    title: 'catégorie parente : inclut ses sous-catégories',
    filters: ({ categories: tree }) => ({ categoryId: tree.parent }),
    expected: ['a', 'b', 'd'],
  },
  {
    title: 'sous-catégorie : sans les produits du parent',
    filters: ({ categories: tree }) => ({ categoryId: tree.child }),
    expected: ['b', 'd'],
  },
  {
    title: 'valeur inconnue du référentiel : contrainte à part, aucun produit',
    filters: ({ material }) => ({ attributeValueIds: [material.m1, 2_000_000_000] }),
    expected: [],
  },
]
