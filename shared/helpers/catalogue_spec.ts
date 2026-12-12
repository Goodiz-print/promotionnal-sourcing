/**
 * Lecture des classeurs du référentiel (instantanés JSON) et construction du
 * référentiel voulu. Fonctions pures : aucune base, aucun fichier.
 * Voir `docs/catalogue-filters.md`.
 */
import type { AttributeDataType } from '../types/attribute.js'
import { MATERIAL_ATTRIBUTE_SLUG } from '../types/catalogue_filters.js'
import {
  SPEC_STATUS_REMOVED,
  SPEC_STATUS_REVIEWED,
  type Referential,
  type ReferentialAttribute,
  type ReferentialLink,
  type ReferentialRange,
  type ReferentialScope,
  type ReferentialValue,
  type SpecCategory,
  type SpecDecisions,
  type SpecFieldRow,
  type SpecFieldType,
  type SpecFilterRow,
  type SpecSnapshotRow,
  type WantedReferentialInput,
} from '../types/catalogue_spec.js'

/** Slug de l'attribut « Matière » (liste fermée), déclaré par le registre des filtres communs. */
export { MATERIAL_ATTRIBUTE_SLUG }

/** Position du premier filtre propre à une sous-catégorie (après les filtres communs). */
export const SPEC_FILTER_POSITION_START = 10

/** Position du premier champ de fiche qui n'est pas un filtre. */
export const SPEC_FIELD_POSITION_START = 100

const SPEC_VALUE_SEPARATOR = '·'
const SPEC_RANGES_PREFIX = /tranches\s*:/i
const YES = 'Oui'

const ATTRIBUTE_TYPE_BY_SPEC_TYPE: Record<SpecFieldType, AttributeDataType> = {
  'liste': 'enum',
  'liste multiple': 'enum',
  'oui/non': 'boolean',
  'nombre': 'number',
  'texte': 'string',
}

/** Une ligne du classeur située dans l'arbre et rattachée à son attribut. */
interface SpecLine {
  field: SpecFieldRow
  filter: SpecFilterRow | null
  categorySlug: string
  attributeSlug: string
  /** Rang de la ligne dans sa sous-catégorie (ordre du classeur). */
  rank: number
}

function text(cell: string | number | null | undefined): string | null {
  if (cell === null || cell === undefined) return null
  const trimmed = String(cell).trim()
  return trimmed === '' ? null : trimmed
}

/** Découpe « A · B · C » en libellés, sans vide. */
export function splitSpecValues(cell: string | number | null | undefined): string[] {
  return (text(cell) ?? '')
    .split(SPEC_VALUE_SEPARATOR)
    .map((value) => value.trim())
    .filter((value) => value !== '')
}

/** Nombre écrit à la française : « 5 000 » → 5000, « 1,5 » → 1.5. `null` si illisible. */
export function parseSpecNumber(raw: string): number | null {
  const normalized = raw.replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null
  return Number(normalized)
}

function parseSpecRange(token: string): ReferentialRange | null {
  const below = /^<\s*(.+)$/.exec(token)
  if (below) return closedRange(null, parseSpecNumber(below[1]))
  const above = /^>\s*(.+)$/.exec(token)
  if (above) return closedRange(parseSpecNumber(above[1]), null)
  const between = /^(.+?)\s*[-–]\s*(.+)$/.exec(token)
  if (!between) return null
  const [minValue, maxValue] = [parseSpecNumber(between[1]), parseSpecNumber(between[2])]
  return minValue === null || maxValue === null ? null : { minValue, maxValue }
}

function closedRange(minValue: number | null, maxValue: number | null): ReferentialRange | null {
  return minValue === null && maxValue === null ? null : { minValue, maxValue }
}

/**
 * Tranches d'un filtre numérique, lues dans son commentaire :
 * « Filtre par tranches : < 400 · 400-600 · > 900 ». Vide si le commentaire
 * n'en annonce pas, ou si une seule tranche est illisible.
 */
export function parseSpecRanges(comment: string | number | null | undefined): ReferentialRange[] {
  const content = text(comment)
  if (content === null || !SPEC_RANGES_PREFIX.test(content)) return []
  const ranges = splitSpecValues(content.split(SPEC_RANGES_PREFIX)[1]).map(parseSpecRange)
  return ranges.every((range) => range !== null) ? ranges : []
}

/** Slug dérivé d'un libellé français : « Âge minimum » → `age-minimum`. */
export function slugifySpecLabel(label: string): string {
  return label
    .replace(/œ/gi, 'oe')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Type d'attribut d'un type de champ du classeur. */
export function specAttributeType(type: SpecFieldType): AttributeDataType {
  return ATTRIBUTE_TYPE_BY_SPEC_TYPE[type]
}

/** Ligne « Champs par catégorie » typée. */
export function toSpecFieldRow(row: SpecSnapshotRow): SpecFieldRow {
  return {
    row: Number(row.row),
    categoryName: text(row['Catégorie (niveau 1)']) ?? '',
    subcategoryName: text(row['Sous-catégorie (niveau 2)']) ?? '',
    label: text(row['Champ']) ?? '',
    type: text(row['Type']) as SpecFieldType,
    unit: text(row['Unité']),
    values: splitSpecValues(row['Valeurs possibles']),
    isRequired: text(row['Obligatoire pour publication']) === YES,
    isFilter: text(row['Sert de filtre']) === YES,
    status: text(row['Statut']),
  }
}

/** Ligne « Filtres par catégorie » typée. */
export function toSpecFilterRow(row: SpecSnapshotRow): SpecFilterRow {
  const type = text(row['Type']) as SpecFieldType
  return {
    row: Number(row.row),
    categoryName: text(row['Catégorie (niveau 1)']) ?? '',
    subcategoryName: text(row['Sous-catégorie (niveau 2)']) ?? '',
    order: Number(row['Ordre']),
    label: text(row['Filtre']) ?? '',
    type,
    unit: text(row['Unité']),
    isDefaultVisible: text(row['Affiché par défaut']) === YES,
    ranges: type === 'nombre' ? parseSpecRanges(row['Commentaire']) : [],
    status: text(row['Statut']),
  }
}

/** Une ligne est retenue : « Validé » en portée `reviewed`, tout sauf « Supprimer » en `all`. */
export function isSpecRowInScope(status: string | null, scope: ReferentialScope): boolean {
  if (scope === 'reviewed') return status === SPEC_STATUS_REVIEWED
  return status !== SPEC_STATUS_REMOVED
}

/** Slug de la sous-catégorie désignée par ses deux noms ; `null` si inconnue. */
export function resolveSpecCategorySlug(
  categories: readonly SpecCategory[],
  names: { categoryName: string; subcategoryName: string }
): string | null {
  const parent = categories.find(
    (category) => category.parentSlug === null && category.name === names.categoryName
  )
  if (!parent) return null
  const child = categories.find(
    (category) => category.parentSlug === parent.slug && category.name === names.subcategoryName
  )
  return child?.slug ?? null
}

/** Le champ désigne la liste fermée des matières (lien vers `material`, pas d'attribut). */
export function isSpecMaterialField(field: SpecFieldRow, decisions: SpecDecisions): boolean {
  return field.type === 'liste' && decisions.materialLabels.includes(field.label)
}

function isListType(type: SpecFieldType): boolean {
  return type === 'liste' || type === 'liste multiple'
}

/** Slug d'un attribut partagé, dérivé du libellé et de l'unité : `contenance-l`. */
export function sharedSpecSlug(label: string, unit: string | null): string {
  const labelSlug = slugifySpecLabel(label)
  const unitSlug = unit === null ? '' : slugifySpecLabel(unit)
  if (unitSlug === '' || labelSlug.endsWith(unitSlug)) return labelSlug
  return `${labelSlug}-${unitSlug}`
}

/**
 * Slug de l'attribut d'une ligne. Ordre : matière, identité imposée pour la
 * sous-catégorie, identité partagée imposée, puis règle générale — un oui/non,
 * un nombre, un texte et les listes déclarées partagées vont à l'attribut du
 * même libellé et de la même unité ; toute autre liste est propre à la
 * sous-catégorie.
 */
export function specAttributeSlug(
  field: SpecFieldRow,
  categorySlug: string,
  decisions: SpecDecisions
): string {
  if (isSpecMaterialField(field, decisions)) return MATERIAL_ATTRIBUTE_SLUG
  const label = decisions.labelAliases[field.label] ?? field.label
  const imposed =
    decisions.categorySlugs[`${categorySlug}|${label}`] ??
    decisions.sharedSlugs[`${label}|${field.unit ?? ''}`] ??
    decisions.sharedSlugs[label]
  if (imposed) return imposed
  const isShared = !isListType(field.type) || decisions.sharedListLabels.includes(label)
  const shared = sharedSpecSlug(label, field.unit)
  return isShared ? shared : `${categorySlug}-${shared}`
}

function lineKey(row: { categoryName: string; subcategoryName: string; label: string }): string {
  return [row.categoryName, row.subcategoryName, row.label].join('|')
}

/** Lignes retenues par la portée, situées dans l'arbre, avec leur ligne de filtre. */
function specLines(input: WantedReferentialInput): SpecLine[] {
  const filters = new Map(
    input.filters
      .filter((filter) => isSpecRowInScope(filter.status, input.scope))
      .map((filter) => [lineKey(filter), filter])
  )
  const ranks = new Map<string, number>()
  return input.fields
    .filter((field) => isSpecRowInScope(field.status, input.scope))
    .flatMap((field) => {
      const categorySlug = resolveSpecCategorySlug(input.categories, field)
      if (categorySlug === null) return []
      const rank = ranks.get(categorySlug) ?? 0
      ranks.set(categorySlug, rank + 1)
      const filter = field.isFilter ? (filters.get(lineKey(field)) ?? null) : null
      const attributeSlug = specAttributeSlug(field, categorySlug, input.decisions)
      return [{ field, filter, categorySlug, attributeSlug, rank }]
    })
}

/** Un texte n'est jamais un filtre, même si le classeur le coche (« Dimensions »). */
function isFilterLine(line: SpecLine): boolean {
  return line.filter !== null && line.field.type !== 'texte'
}

function toLink(line: SpecLine): ReferentialLink {
  const isFilter = isFilterLine(line)
  return {
    categorySlug: line.categorySlug,
    attributeSlug: line.attributeSlug,
    isRequiredForPublication: line.field.isRequired,
    isFilter,
    isDefaultVisible: line.filter?.isDefaultVisible ?? true,
    position:
      isFilter && line.filter
        ? SPEC_FILTER_POSITION_START + line.filter.order - 1
        : SPEC_FIELD_POSITION_START + line.rank,
    ranges: isFilter ? (line.filter?.ranges ?? []) : [],
    managedBy: 'spec',
  }
}

function specValue(slug: string, label: string, position: number): ReferentialValue {
  return {
    slug,
    labels: { fr: label },
    position,
    synonyms: [],
    hex: null,
    parentKey: null,
    managedBy: 'spec',
  }
}

/** Valeurs imposées d'un attribut (tailles) : la liste de la décision, pas celle des lignes. */
function fixedValues(fixed: SpecDecisions['fixedAttributes'][string]): ReferentialValue[] {
  return fixed.values.map((value, position) => ({
    ...specValue(value.slug, value.label, position),
    synonyms: value.synonyms ?? [],
  }))
}

/**
 * Valeurs d'une liste : celles du classeur dans leur ordre de première
 * apparition, une valeur déjà connue gardant son slug (retrouvée par libellé) ;
 * les valeurs connues absentes du classeur suivent, jamais supprimées.
 */
function listValues(lines: SpecLine[], known: ReferentialValue[]): ReferentialValue[] {
  const knownByLabel = new Map(known.map((value) => [value.labels.fr, value]))
  const labels = [...new Set(lines.flatMap((line) => line.field.values))]
  const fromSpec = labels.map((label, position) => {
    const existing = knownByLabel.get(label)
    if (existing) return { ...existing, position, managedBy: 'spec' as const }
    return specValue(slugifySpecLabel(label), label, position)
  })
  const kept = known
    .filter((value) => !labels.includes(value.labels.fr))
    .map((value, index) => ({ ...value, position: labels.length + index }))
  return [...fromSpec, ...kept]
}

/** Valeurs d'un attribut : imposées par décision, lues dans les lignes d'une liste, ou aucune. */
function attributeValues(lines: SpecLine[], context: AttributeContext): ReferentialValue[] {
  if (context.fixed) return fixedValues(context.fixed)
  if (!isListType(lines[0].field.type)) return []
  return listValues(lines, context.base?.values ?? [])
}

interface AttributeContext {
  base: ReferentialAttribute | undefined
  fixed: SpecDecisions['fixedAttributes'][string] | undefined
  isVariantAxis: boolean
}

function toAttribute(lines: SpecLine[], context: AttributeContext): ReferentialAttribute {
  const { field, attributeSlug: slug } = lines[0]
  const { base, fixed } = context
  const isMultiple = fixed?.isMultiple ?? field.type === 'liste multiple'
  const wasFilterable = base?.isFilterable ?? false
  return {
    slug,
    type: specAttributeType(field.type),
    names: { ...base?.names, fr: fixed?.name ?? field.label },
    unit: field.unit,
    isFilterable: wasFilterable || lines.some(isFilterLine),
    isMultiple,
    filterMode: isMultiple ? 'all' : 'any',
    isVariantAxis: context.isVariantAxis,
    managedBy: 'spec',
    values: attributeValues(lines, context),
  }
}

/** La matière connue sous ce libellé (libellé ou synonyme, sans casse) ; `null` sinon. */
export function findMaterialSlug(
  material: ReferentialAttribute,
  label: string,
  decisions: SpecDecisions
): string | null {
  const wanted = label.toLowerCase()
  const match = material.values.find((value) =>
    [value.labels.fr, ...value.synonyms].some((known) => known.toLowerCase() === wanted)
  )
  return match?.slug ?? decisions.materialSynonyms[label] ?? null
}

/** Matière enrichie des synonymes sûrs rencontrés dans les lignes retenues. */
function withMaterialSynonyms(
  material: ReferentialAttribute,
  lines: SpecLine[],
  decisions: SpecDecisions
): ReferentialAttribute {
  const labels = [...new Set(lines.flatMap((line) => line.field.values))]
  const additions = Map.groupBy(
    labels.filter((label) => typeof decisions.materialSynonyms[label] === 'string'),
    (label) => decisions.materialSynonyms[label] as string
  )
  const values = material.values.map((value) => {
    const known = value.synonyms.map((synonym) => synonym.toLowerCase())
    const added = (additions.get(value.slug) ?? []).filter(
      (label) => !known.includes(label.toLowerCase())
    )
    return added.length === 0 ? value : { ...value, synonyms: [...value.synonyms, ...added] }
  })
  return { ...material, values }
}

function specAttributes(lines: SpecLine[], input: WantedReferentialInput): ReferentialAttribute[] {
  const baseBySlug = new Map(input.base.attributes.map((attribute) => [attribute.slug, attribute]))
  const bySlug = Map.groupBy(lines, (line) => line.attributeSlug)
  return [...bySlug.entries()].map(([slug, group]) => {
    const base = baseBySlug.get(slug)
    if (slug === MATERIAL_ATTRIBUTE_SLUG && base) {
      return withMaterialSynonyms(base, group, input.decisions)
    }
    return toAttribute(group, {
      base,
      fixed: input.decisions.fixedAttributes[slug],
      isVariantAxis: input.decisions.variantAxisSlugs.includes(slug),
    })
  })
}

/** Deux lignes d'une sous-catégorie sur le même attribut : un seul lien, le plus exigeant. */
function mergeLinks(first: ReferentialLink, second: ReferentialLink): ReferentialLink {
  return {
    ...first,
    isRequiredForPublication: first.isRequiredForPublication || second.isRequiredForPublication,
    isFilter: first.isFilter || second.isFilter,
    position: Math.min(first.position, second.position),
    ranges: first.ranges.length > 0 ? first.ranges : second.ranges,
  }
}

function linkKey(link: { categorySlug: string; attributeSlug: string }): string {
  return `${link.categorySlug}/${link.attributeSlug}`
}

function specLinks(lines: SpecLine[]): ReferentialLink[] {
  const byKey = Map.groupBy(lines.map(toLink), linkKey)
  return [...byKey.values()].map((links) => links.reduce(mergeLinks))
}

/** `overrides` remplace les éléments de `base` de même clé, les autres s'ajoutent à la suite. */
function overlay<T>(base: T[], overrides: T[], key: (item: T) => string): T[] {
  const byKey = new Map(overrides.map((item) => [key(item), item]))
  const baseKeys = new Set(base.map(key))
  return [
    ...base.map((item) => byKey.get(key(item)) ?? item),
    ...overrides.filter((item) => !baseKeys.has(key(item))),
  ]
}

/**
 * Référentiel voulu : celui d'aujourd'hui (`base`), complété et corrigé par les
 * lignes des classeurs retenues par la portée. Aucun attribut, aucune valeur ni
 * aucun lien de `base` ne disparaît.
 */
export function buildWantedReferential(input: WantedReferentialInput): Referential {
  const lines = specLines(input)
  return {
    attributes: overlay(input.base.attributes, specAttributes(lines, input), (a) => a.slug),
    links: overlay(input.base.links, specLinks(lines), linkKey),
  }
}
