import type {
  CategoryFacetType,
  CategoryFacetValueType,
  CategoryType,
} from '#shared/types/category'

/** Fabriques de données des specs de la barre de filtres du catalogue. */

export const catalogueTranslations: Record<string, string> = {
  'products.index.category': 'Catégorie',
  'products.index.allCategories': 'Toutes les catégories',
  'products.index.selectCategoryForFilters':
    'Sélectionnez une catégorie pour afficher ses filtres.',
  'products.index.filtersTitle': 'Filtres',
  'products.index.reset': 'Réinitialiser',
  'products.index.rangeUnder': '< {max}',
  'products.index.rangeOver': '≥ {min}',
  'products.index.rangeBetween': '{min}–{max}',
  'products.index.newOnly': 'Nouveautés',
  'products.index.ecoOnly': 'Éco-responsable',
  'products.index.origin.title': 'Provenance',
  'products.index.origin.france': 'France',
  'products.index.origin.europe': 'Europe',
  'products.index.origin.other': 'Hors Europe',
  'products.index.price.title': 'Prix unitaire HT',
  'products.index.price.currency': '€',
  'products.index.moq.title': 'Quantité minimum',
  'products.index.moq.any': 'Toutes les quantités',
  'products.index.moq.atMost': '≤ {max}',
  'products.index.certifications.title': 'Labels de conformité',
  'products.index.certifications.domains.textile': 'Textile',
  'products.index.supplier.title': 'Fournisseur',
  'products.index.supplier.search': 'Rechercher un fournisseur',
  'products.index.supplier.empty': 'Aucun fournisseur ne correspond.',
  'products.index.color.title': 'Couleur',
  'products.index.color.more': 'Plus de couleurs',
  'products.index.color.less': 'Moins de couleurs',
  'products.index.color.shades': 'Nuances',
  'products.index.allCriteria': 'Tous les critères cochés',
  'products.index.yes': 'Oui',
  'products.index.bounds.min': 'Min',
  'products.index.bounds.max': 'Max',
  'products.index.moreFilters': '{count, plural, =0 {Plus de filtres} other {Plus de filtres (#)}}',
  'products.index.lessFilters': 'Moins de filtres',
}

export function makeCategory(
  id: number,
  name: string,
  parentId: number | null = null
): CategoryType {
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

export function makeFacetValue(
  id: number,
  label: string,
  overrides: Partial<CategoryFacetValueType> = {}
): CategoryFacetValueType {
  return {
    id,
    attributeId: 1,
    value: label.toLowerCase(),
    label,
    slug: label.toLowerCase(),
    synonyms: [],
    hex: null,
    parentValueId: null,
    position: 0,
    createdAt: '2026-12-12T00:00:00.000Z',
    updatedAt: null,
    count: null,
    ...overrides,
  }
}

export function makeFacet(
  overrides: Partial<CategoryFacetType> & { slug: string }
): CategoryFacetType {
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
