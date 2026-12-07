/**
 * Référence interne des produits : `<PRÉFIXE>-<RÉFÉRENCE FOURNISSEUR>`
 * (ex. `PFC-10234500`).
 *
 * Le préfixe est propre à chaque fournisseur et figé à sa création : les
 * 3 premiers caractères alphanumériques de son nom, ou plus seulement si ces
 * 3 caractères sont déjà pris par un autre fournisseur. Il ne contient jamais
 * de tiret : le premier tiret d'une référence interne sépare donc toujours le
 * préfixe de la référence fournisseur, ce qui rend la référence interne unique
 * dès que le préfixe l'est et que la référence fournisseur l'est chez ce
 * fournisseur.
 */

/** Longueur standard d'un préfixe. */
export const REFERENCE_PREFIX_LENGTH = 3

/** Longueur de la colonne `suppliers.reference_prefix`. */
export const REFERENCE_PREFIX_MAX_LENGTH = 8

/**
 * Longueur maximale d'une référence fournisseur (`products.supplier_reference`),
 * alignée sur `products.external_id` (identifiant des flux).
 */
export const SUPPLIER_REFERENCE_MAX_LENGTH = 100

/** Longueur de `products.reference` : préfixe, tiret et référence fournisseur. */
export const INTERNAL_REFERENCE_MAX_LENGTH = 120

/** Contrainte d'unicité de `suppliers.reference_prefix`. */
export const REFERENCE_PREFIX_CONSTRAINT = 'suppliers_reference_prefix_unique'

/**
 * Contraintes d'unicité des références d'un produit : référence fournisseur
 * (par fournisseur) et référence interne (globale).
 */
export const PRODUCT_REFERENCE_CONSTRAINTS = [
  'products_supplier_id_supplier_reference_unique',
  'products_reference_unique',
] as const

/** Préfixe de repli pour un nom sans aucun caractère exploitable. */
const EMPTY_NAME_PREFIX = 'SUP'

/** Caractère de complément d'un nom trop court. */
const PADDING_CHAR = 'X'

/**
 * Nom réduit à ses caractères `A-Z0-9`, sans accents, en majuscules
 * (`PF Concept` → `PFCONCEPT`, `Ébène & Co` → `EBENECO`).
 */
export function normalizePrefixSource(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

/** Source du préfixe, complétée à 3 caractères (`SUP` si le nom est vide). */
function prefixSource(name: string): string {
  const source = normalizePrefixSource(name)
  if (source.length === 0) return EMPTY_NAME_PREFIX
  return source.padEnd(REFERENCE_PREFIX_LENGTH, PADDING_CHAR)
}

/**
 * Préfixes candidats, du plus court au plus long : 3 caractères, puis 4…
 * jusqu'à la longueur du nom (bornée à la colonne).
 */
export function referencePrefixCandidates(name: string): string[] {
  const source = prefixSource(name)
  const longest = Math.min(source.length, REFERENCE_PREFIX_MAX_LENGTH)
  return Array.from({ length: longest - REFERENCE_PREFIX_LENGTH + 1 }, (_, index) =>
    source.slice(0, REFERENCE_PREFIX_LENGTH + index)
  )
}

/**
 * Premier préfixe libre pour ce nom. Quand tous les candidats sont pris,
 * repli numéroté sur la base de 3 caractères (`PFC2`, `PFC3`…) : parmi
 * `taken.size + 1` numéros, au moins un est forcément libre.
 */
export function pickReferencePrefix(name: string, taken: ReadonlySet<string>): string {
  const free = referencePrefixCandidates(name).find((candidate) => !taken.has(candidate))
  if (free) return free

  const base = prefixSource(name).slice(0, REFERENCE_PREFIX_LENGTH)
  const numbered = Array.from({ length: taken.size + 1 }, (_, index) => `${base}${index + 2}`)
  return numbered.find((candidate) => !taken.has(candidate)) as string
}

/**
 * Référence interne d'un produit : `<PRÉFIXE>-<RÉFÉRENCE FOURNISSEUR>`. La
 * référence fournisseur est reprise **telle quelle** (le formulaire la nettoie
 * à la saisie) : deux références distinctes chez le fournisseur (`AB 12`,
 * `AB-12`, `AB 12 `) donnent deux références internes distinctes, et
 * l'unicité par fournisseur suffit à garantir celle de la référence interne.
 */
export function buildInternalReference(prefix: string, supplierReference: string): string {
  return `${prefix}-${supplierReference}`
}

/** Fournisseur à doter d'un préfixe lors du backfill. */
export interface PrefixBackfillSupplier {
  id: number
  name: string
}

/**
 * Préfixes de fournisseurs existants, attribués dans l'ordre reçu (trier par
 * `id` : le plus ancien garde les 3 caractères en cas de collision).
 */
export function assignSupplierPrefixes(suppliers: PrefixBackfillSupplier[]): Map<number, string> {
  const taken = new Set<string>()
  return new Map(
    suppliers.map((supplier) => {
      const prefix = pickReferencePrefix(supplier.name, taken)
      taken.add(prefix)
      return [supplier.id, prefix]
    })
  )
}

/** Produit existant dont les références sont à recalculer. */
export interface ReferenceBackfillProduct {
  id: number
  supplierId: number
  /** Meilleure référence fournisseur connue (`external_id`, `reference` ou slug). */
  source: string
}

/** Références calculées d'un produit. */
export interface ReferenceBackfillRow {
  id: number
  supplierReference: string
  reference: string
}

/** `base` suivi de `suffix`, tronquée pour tenir dans la colonne. */
function withSuffix(base: string, suffix: string): string {
  return `${base.slice(0, SUPPLIER_REFERENCE_MAX_LENGTH - suffix.length)}${suffix}`
}

/**
 * Première référence fournisseur libre pour ce produit : la référence telle
 * quelle, puis `-<id>`, puis `-<id>-2`, `-<id>-3`… Le suffixe lui-même peut
 * coïncider avec la référence d'un autre produit (`X-11` existant, doublon de
 * `X` d'id 11) : chaque candidat est donc vérifié. Parmi `used.size + 2`
 * candidats distincts, au moins un est forcément libre.
 */
function freeSupplierReference(
  product: ReferenceBackfillProduct,
  prefix: string,
  used: ReadonlySet<string>
): string {
  const base = product.source.slice(0, SUPPLIER_REFERENCE_MAX_LENGTH)
  const suffixes = [
    '',
    ...Array.from({ length: used.size + 1 }, (_, index) =>
      index === 0 ? `-${product.id}` : `-${product.id}-${index + 1}`
    ),
  ]
  const free = suffixes
    .map((suffix) => withSuffix(base, suffix))
    .find((candidate) => !used.has(buildInternalReference(prefix, candidate)))
  return free as string
}

/**
 * Références fournisseur et internes des produits existants. Une référence
 * interne déjà attribuée (doublon chez un même fournisseur) est désambiguïsée
 * par l'id du produit : `<référence>-<id>` (voir `freeSupplierReference`).
 */
export function planReferenceBackfill(
  products: ReferenceBackfillProduct[],
  prefixes: ReadonlyMap<number, string>
): ReferenceBackfillRow[] {
  const used = new Set<string>()
  return products.map((product) => {
    const prefix = prefixes.get(product.supplierId) ?? EMPTY_NAME_PREFIX
    const supplierReference = freeSupplierReference(product, prefix, used)
    const reference = buildInternalReference(prefix, supplierReference)
    used.add(reference)
    return { id: product.id, supplierReference, reference }
  })
}

/**
 * Référence d'un produit vue par son fournisseur (mails de demande de devis) :
 * la sienne d'abord, la référence interne de la plateforme entre parenthèses.
 */
export function supplierFacingReference(supplierReference: string, reference: string): string {
  return `${supplierReference} (${reference})`
}
