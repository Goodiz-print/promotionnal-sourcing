/**
 * Référence interne des produits : `<PRÉFIXE>-<NUMÉRO>` (ex. `PFC-000123`).
 *
 * - Le préfixe est propre à chaque fournisseur et figé à sa création : les
 *   3 premiers caractères alphanumériques de son nom, ou plus seulement si ces
 *   3 caractères sont déjà pris par un autre fournisseur. Il ne contient
 *   jamais de tiret.
 * - Le numéro est séquentiel **par fournisseur** (compteur
 *   `suppliers.reference_counter`), attribué à la création du produit puis
 *   figé. Il ne dit rien de la référence du fournisseur : un acheteur ne peut
 *   pas en déduire la référence à demander directement au fournisseur.
 *
 * Préfixe unique + numéro unique chez ce fournisseur = référence unique.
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

/** Chiffres minimum du numéro (complété par des zéros : `000123`). */
export const REFERENCE_NUMBER_DIGITS = 6

/**
 * Longueur de `products.reference`. Dimensionnée pour l'ancien format
 * `<PRÉFIXE>-<RÉFÉRENCE FOURNISSEUR>` (migration 048, déjà déployée) et gardée
 * telle quelle : un préfixe, un tiret et un numéro y tiennent largement.
 */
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
    .replace(/[\u0300-\u036f]/g, '')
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
 * Référence interne d'un produit : préfixe du fournisseur et numéro du produit
 * chez ce fournisseur, sur 6 chiffres au moins (`PFC-000123`, `PFC-1234567`).
 */
export function buildInternalReference(prefix: string, sequence: number): string {
  return `${prefix}-${String(sequence).padStart(REFERENCE_NUMBER_DIGITS, '0')}`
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

/** Produit existant dont les références sont à calculer. */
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

/** Clé d'unicité d'une référence fournisseur : unique **par fournisseur**. */
function supplierReferenceKey(supplierId: number, supplierReference: string): string {
  return `${supplierId}:${supplierReference}`
}

/**
 * Première référence fournisseur libre pour ce produit chez son fournisseur :
 * la référence telle quelle, puis `-<id>`, puis `-<id>-2`… Le suffixe lui-même
 * peut coïncider avec la référence d'un autre produit (`X-11` existant,
 * doublon de `X` d'id 11) : chaque candidat est donc vérifié. Parmi
 * `used.size + 2` candidats distincts, au moins un est forcément libre.
 */
function freeSupplierReference(
  product: ReferenceBackfillProduct,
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
    .find((candidate) => !used.has(supplierReferenceKey(product.supplierId, candidate)))
  return free as string
}

/** Produit existant à numéroter chez son fournisseur. */
export interface ReferenceNumberingProduct {
  id: number
  supplierId: number
}

/** Référence interne attribuée à un produit existant. */
export interface ReferenceNumberingRow {
  id: number
  reference: string
}

/**
 * Références internes des produits existants, reçus par `id` croissant :
 * numérotés de 1 à n chez chaque fournisseur, dans l'ordre de création. Le
 * compteur d'un fournisseur vaut ensuite son nombre de produits.
 */
export function planReferenceNumbering(
  products: ReferenceNumberingProduct[],
  prefixes: ReadonlyMap<number, string>
): ReferenceNumberingRow[] {
  const counters = new Map<number, number>()
  return products.map((product) => {
    const sequence = (counters.get(product.supplierId) ?? 0) + 1
    counters.set(product.supplierId, sequence)
    const prefix = prefixes.get(product.supplierId) ?? EMPTY_NAME_PREFIX
    return { id: product.id, reference: buildInternalReference(prefix, sequence) }
  })
}

/**
 * Références des produits existants, reçus par `id` croissant : référence
 * fournisseur dédoublonnée chez chaque fournisseur (voir
 * `freeSupplierReference`), référence interne numérotée par fournisseur (voir
 * `planReferenceNumbering`).
 */
export function planReferenceBackfill(
  products: ReferenceBackfillProduct[],
  prefixes: ReadonlyMap<number, string>
): ReferenceBackfillRow[] {
  const used = new Set<string>()
  const numbered = planReferenceNumbering(products, prefixes)
  return products.map((product, index) => {
    const supplierReference = freeSupplierReference(product, used)
    used.add(supplierReferenceKey(product.supplierId, supplierReference))
    return { id: product.id, supplierReference, reference: numbered[index].reference }
  })
}

/**
 * Référence d'un produit vue par son fournisseur (mails de demande de devis) :
 * la sienne d'abord, la référence interne de la plateforme entre parenthèses.
 */
export function supplierFacingReference(supplierReference: string, reference: string): string {
  return `${supplierReference} (${reference})`
}
