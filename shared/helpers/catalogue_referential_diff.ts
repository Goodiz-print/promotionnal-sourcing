/**
 * Écart entre le référentiel voulu et celui lu en base. Fonction pure : le
 * service n'écrit que ce que l'écart liste. Voir `docs/catalogue-filters.md`.
 */
import type {
  Referential,
  ReferentialAttribute,
  ReferentialDiff,
  ReferentialDiffInput,
  ReferentialMode,
  ReferentialValue,
} from '../types/catalogue_spec.js'

interface KeyedValue {
  attributeSlug: string
  value: ReferentialValue
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * `current` porte tout ce que `wanted` demande : même valeur pour chaque clé de
 * `wanted`, récursivement pour les objets (une traduction en plus en base ne
 * compte pas comme un écart), à l'identique pour les tableaux et les scalaires.
 */
export function coversReferentialRow(current: unknown, wanted: unknown): boolean {
  if (!isPlainObject(wanted)) return JSON.stringify(current) === JSON.stringify(wanted)
  if (!isPlainObject(current)) return false
  return Object.keys(wanted).every((key) => coversReferentialRow(current[key], wanted[key]))
}

/** Clé d'une valeur : `<slug d'attribut>/<slug de valeur>`. */
export function referentialValueKey(attributeSlug: string, valueSlug: string): string {
  return `${attributeSlug}/${valueSlug}`
}

/** Clé d'un lien : `<slug de catégorie>/<slug d'attribut>`. */
export function referentialLinkKey(link: { categorySlug: string; attributeSlug: string }): string {
  return `${link.categorySlug}/${link.attributeSlug}`
}

function keyedValues(referential: Referential): KeyedValue[] {
  return referential.attributes.flatMap((attribute) =>
    attribute.values.map((value) => ({ attributeSlug: attribute.slug, value }))
  )
}

function valueKey(entry: KeyedValue): string {
  return referentialValueKey(entry.attributeSlug, entry.value.slug)
}

/** Champs d'un attribut, sans ses valeurs (comparées et écrites à part). */
export function referentialAttributeFields(
  attribute: ReferentialAttribute
): Omit<ReferentialAttribute, 'values'> {
  const fields: Partial<ReferentialAttribute> = { ...attribute }
  delete fields.values
  return fields as Omit<ReferentialAttribute, 'values'>
}

interface SaveOptions<T> {
  key: (row: T) => string
  mode: ReferentialMode
  /** Ce qui est comparé à la ligne de la base. */
  fields: (row: T) => unknown
  /** La même ligne, laissée à la main de l'admin. */
  asAdmin: (row: T) => T
}

/**
 * Lignes à écrire. `authoritative` : celles qui manquent ou diffèrent.
 * `bootstrap` : seulement celles qui manquent, laissées à la main de l'admin.
 */
function rowsToSave<T>(wanted: T[], current: Map<string, unknown>, options: SaveOptions<T>): T[] {
  const missing = wanted.filter((row) => !current.has(options.key(row)))
  if (options.mode === 'bootstrap') return missing.map(options.asAdmin)
  const changed = wanted.filter((row) => {
    const existing = current.get(options.key(row))
    return existing !== undefined && !coversReferentialRow(existing, options.fields(row))
  })
  return [...missing, ...changed]
}

/** Lignes `spec` de la base absentes du référentiel voulu. */
function disappeared<T extends { managedBy: string }>(
  current: T[],
  wantedKeys: Set<string>,
  key: (row: T) => string
): T[] {
  return current.filter((row) => row.managedBy === 'spec' && !wantedKeys.has(key(row)))
}

function asAdmin<T extends { managedBy: string }>(row: T): T {
  return { ...row, managedBy: 'admin' }
}

function savePlan(input: ReferentialDiffInput) {
  const { wanted, current, mode } = input
  const currentAttributes = new Map(
    current.attributes.map((a) => [a.slug, referentialAttributeFields(a)])
  )
  const currentValues = new Map(keyedValues(current).map((entry) => [valueKey(entry), entry.value]))
  const currentLinks = new Map(current.links.map((link) => [referentialLinkKey(link), link]))
  return {
    attributesToSave: rowsToSave(wanted.attributes, currentAttributes, {
      key: (attribute) => attribute.slug,
      mode,
      fields: referentialAttributeFields,
      asAdmin,
    }),
    valuesToSave: rowsToSave(keyedValues(wanted), currentValues, {
      key: valueKey,
      mode,
      fields: (entry) => entry.value,
      asAdmin: (entry) => ({ ...entry, value: asAdmin(entry.value) }),
    }),
    linksToSave: rowsToSave(wanted.links, currentLinks, {
      key: referentialLinkKey,
      mode,
      fields: (link) => link,
      asAdmin,
    }),
  }
}

function removalPlan(input: ReferentialDiffInput) {
  const { wanted, current, usage } = input
  const wantedSlugs = new Set(wanted.attributes.map((attribute) => attribute.slug))
  const wantedValueKeys = new Set(keyedValues(wanted).map(valueKey))
  const wantedLinkKeys = new Set(wanted.links.map(referentialLinkKey))

  const attributes = disappeared(current.attributes, wantedSlugs, (attribute) => attribute.slug)
  const values = keyedValues(current)
    .filter((entry) => wantedSlugs.has(entry.attributeSlug))
    .filter((entry) => entry.value.managedBy === 'spec' && !wantedValueKeys.has(valueKey(entry)))
  const isAttributeUsed = (attribute: ReferentialAttribute) =>
    usage.attributeSlugs.has(attribute.slug)
  const isValueUsed = (entry: KeyedValue) => usage.valueKeys.has(valueKey(entry))

  return {
    attributesToRemove: attributes.filter((a) => !isAttributeUsed(a)).map((a) => a.slug),
    valuesToRemove: values
      .filter((entry) => !isValueUsed(entry))
      .map((entry) => ({ attributeSlug: entry.attributeSlug, valueSlug: entry.value.slug })),
    linksToRemove: disappeared(current.links, wantedLinkKeys, referentialLinkKey).map(
      ({ categorySlug, attributeSlug }) => ({ categorySlug, attributeSlug })
    ),
    kept: [
      ...attributes.filter(isAttributeUsed).map((attribute) => `attribute:${attribute.slug}`),
      ...values.filter(isValueUsed).map((entry) => `value:${valueKey(entry)}`),
    ],
  }
}

const NO_REMOVAL = { attributesToRemove: [], valuesToRemove: [], linksToRemove: [], kept: [] }

/**
 * Écart à écrire. Sans perte : un attribut ou une valeur `spec` disparus du
 * référentiel mais encore portés par un produit ou une déclinaison sont gardés
 * (`kept`) ; l'attribut est seulement détaché de ses catégories. Le mode
 * `bootstrap` ne retire rien.
 */
export function diffReferential(input: ReferentialDiffInput): ReferentialDiff {
  const removal = input.mode === 'authoritative' ? removalPlan(input) : NO_REMOVAL
  return { ...savePlan(input), ...removal }
}

/** L'écart ne demande aucune écriture. */
export function isReferentialDiffEmpty(diff: ReferentialDiff): boolean {
  const writes = [
    diff.attributesToSave,
    diff.valuesToSave,
    diff.linksToSave,
    diff.attributesToRemove,
    diff.valuesToRemove,
    diff.linksToRemove,
  ]
  return writes.every((rows) => rows.length === 0)
}
