import { CATEGORY_TREE } from '#database/data/catalogue/categories'
import {
  CATEGORY_ATTRIBUTE_LINKS,
  FACET_ATTRIBUTES,
  type FacetAttributeSeed,
} from '#database/data/catalogue/category_attributes'
import { COLOR_FAMILIES, COLOR_SHADES } from '#database/data/catalogue/colors'
import { MATERIALS } from '#database/data/catalogue/materials'
import { MULTIPLE_ANY_SLUGS, SPEC_DECISIONS } from '#database/data/catalogue/spec/decisions'
import { loadSpecSnapshot } from '#database/data/catalogue/spec/snapshots'
import {
  buildWantedReferential,
  toSpecFieldRow,
  toSpecFilterRow,
} from '#shared/helpers/catalogue_spec'
import type {
  Referential,
  ReferentialAttribute,
  ReferentialLink,
  ReferentialScope,
  ReferentialValue,
} from '#shared/types/catalogue_spec'

type ValueSeed = Pick<ReferentialValue, 'slug' | 'labels'> & Partial<ReferentialValue>

function value(seed: ValueSeed, position: number): ReferentialValue {
  return { synonyms: [], hex: null, parentKey: null, ...seed, position, managedBy: 'spec' }
}

function listAttribute(
  slug: string,
  names: Record<string, string>,
  values: ValueSeed[]
): ReferentialAttribute {
  return {
    slug,
    type: 'enum',
    names,
    unit: null,
    isFilterable: true,
    isMultiple: MULTIPLE_ANY_SLUGS.includes(slug),
    filterMode: 'any',
    isVariantAxis: SPEC_DECISIONS.variantAxisSlugs.includes(slug),
    managedBy: 'spec',
    values: values.map(value),
  }
}

function colorAttributes(): ReferentialAttribute[] {
  const families = COLOR_FAMILIES.map((family) => ({
    slug: family.slug,
    labels: { ...family.labels },
    hex: family.hex,
    synonyms: [family.labels.fr.toLowerCase(), family.labels.en.toLowerCase()],
  }))
  const shades = COLOR_SHADES.map((shade) => ({
    slug: shade.slug,
    labels: { fr: shade.label },
    hex: shade.hex,
    synonyms: shade.synonyms,
    parentKey: `color/${shade.familySlug}`,
  }))
  return [
    listAttribute('color', { fr: 'Couleur', en: 'Color' }, families),
    listAttribute('color-shade', { fr: 'Couleur — nuance', en: 'Colour — shade' }, shades),
  ]
}

function materialAttribute(): ReferentialAttribute {
  const values = MATERIALS.map((material) => ({
    slug: material.slug,
    labels: { fr: material.label },
    synonyms: material.synonyms,
  }))
  return listAttribute('material', { fr: 'Matière', en: 'Material' }, values)
}

function facetAttribute(seed: FacetAttributeSeed): ReferentialAttribute {
  const values = (seed.values ?? []).map((item) => ({
    slug: item.slug,
    labels: { fr: item.label },
  }))
  return {
    ...listAttribute(seed.slug, { fr: seed.name }, values),
    type: seed.type,
    unit: seed.unit ?? null,
  }
}

function baseLinks(): ReferentialLink[] {
  return CATEGORY_ATTRIBUTE_LINKS.map((link) => ({
    categorySlug: link.categorySlug,
    attributeSlug: link.attributeSlug,
    isRequiredForPublication: link.isRequiredForPublication ?? false,
    isFilter: link.isFilter ?? false,
    isDefaultVisible: true,
    position: link.position,
    ranges: link.ranges ?? [],
    managedBy: 'spec',
  }))
}

/**
 * Référentiel d'aujourd'hui : couleurs, matières et les attributs des trois
 * sous-catégories déjà chargées. C'est tout ce que retient la portée `reviewed`
 * tant qu'aucune ligne des classeurs n'est « Validé ».
 */
export function baseReferential(): Referential {
  return {
    attributes: [
      ...colorAttributes(),
      materialAttribute(),
      ...FACET_ATTRIBUTES.map(facetAttribute),
    ],
    links: baseLinks(),
  }
}

/** Référentiel voulu pour une portée : la base, complétée par les classeurs. */
export function wantedReferential(scope: ReferentialScope): Referential {
  return buildWantedReferential({
    base: baseReferential(),
    fields: loadSpecSnapshot('category_fields').rows.map(toSpecFieldRow),
    filters: loadSpecSnapshot('category_filters').rows.map(toSpecFilterRow),
    categories: CATEGORY_TREE,
    decisions: SPEC_DECISIONS,
    scope,
  })
}
