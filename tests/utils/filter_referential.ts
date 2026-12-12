import type {
  CatalogueFilterReferential,
  FilterAttribute,
  FilterAttributeValue,
  FilterCategory,
} from '#shared/types/catalogue_filters'

/**
 * Référentiel de filtres en mémoire pour les specs unitaires : couleur (famille
 * 10 « bleu », 11 « rouge » ; nuance 20 « marine » → 10), matière en OU (30, 31),
 * marquage en ET (40, 41), oui / non « lave-vaisselle » (attribut 5), contenance
 * numérique (attribut 6) ; catégories 1 ⊃ 2 ⊃ 3, et 4 à part.
 */
const ATTRIBUTES: FilterAttribute[] = [
  { id: 1, slug: 'color', type: 'enum', filterMode: 'any' },
  { id: 2, slug: 'color-shade', type: 'enum', filterMode: 'any' },
  { id: 3, slug: 'material', type: 'enum', filterMode: 'any' },
  { id: 4, slug: 'marking', type: 'enum', filterMode: 'all' },
  { id: 5, slug: 'dishwasher-safe', type: 'boolean', filterMode: 'any' },
  { id: 6, slug: 'capacity', type: 'number', filterMode: 'any' },
]

const VALUES: FilterAttributeValue[] = [
  { id: 10, attributeId: 1, parentValueId: null },
  { id: 11, attributeId: 1, parentValueId: null },
  { id: 20, attributeId: 2, parentValueId: 10 },
  { id: 30, attributeId: 3, parentValueId: null },
  { id: 31, attributeId: 3, parentValueId: null },
  { id: 40, attributeId: 4, parentValueId: null },
  { id: 41, attributeId: 4, parentValueId: null },
]

const CATEGORIES: FilterCategory[] = [
  { id: 1, parentId: null },
  { id: 2, parentId: 1 },
  { id: 3, parentId: 2 },
  { id: 4, parentId: null },
]

const byId = <T extends { id: number }>(rows: T[]) => new Map(rows.map((row) => [row.id, row]))

export const FILTER_REFERENTIAL: CatalogueFilterReferential = {
  attributes: byId(ATTRIBUTES),
  values: byId(VALUES),
  categories: byId(CATEGORIES),
}
