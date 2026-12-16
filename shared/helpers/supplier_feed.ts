/**
 * Utilitaires purs des connecteurs fournisseurs (parsing de valeurs hétérogènes).
 */
import { FEED_IMAGE_EXTENSIONS, SUPPLIER_FEED_KEYS } from '#shared/types/supplier_feed'
import type {
  FeedImageSignature,
  FeedImageSignaturePart,
  FeedImageType,
  NormalizedMarkingPositionExtras,
  NormalizedPackaging,
  NormalizedPackagingExtras,
  NormalizedPriceTier,
  NormalizedProductExtras,
  NormalizedProductSpecs,
  NormalizedVariant,
  NormalizedVariantExtras,
  SupplierPackagingColumns,
  SupplierFeedKey,
  SupplierFeedKeyList,
  SupplierProductDownloads,
  VariantFeedField,
} from '#shared/types/supplier_feed'
import type { ProductStockStatus, ProductVariantInput } from '#shared/types/product'

/**
 * Nombre depuis une valeur de flux : `17,5`, `"0.62"`, `150`, `""`, `null`.
 * Renvoie `null` pour une valeur vide ou non numérique.
 */
export function parseDecimal(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const cleaned = value.trim().replace(/\s/g, '').replace(',', '.')
  if (cleaned === '') return null
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : null
}

/** Entier strictement positif, sinon `null`. */
export function parsePositiveInt(value: unknown): number | null {
  const parsed = parseDecimal(value)
  if (parsed === null || parsed <= 0) return null
  return Math.round(parsed)
}

/**
 * Entier écrit avec des points de milliers (`"24.000"` = 24 000, format
 * espagnol des stocks Makito). Seuls les groupes de trois chiffres sont des
 * milliers : `"24.0"` ou `"0.5"` (décimaux) sont refusés plutôt que lus 240 ou
 * 5. `null` si vide, décimal ou non numérique.
 */
export function parseGroupedInt(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : null
  if (typeof value !== 'string') return null
  const cleaned = value.trim().replace(/\s/g, '')
  if (/^\d+$/.test(cleaned)) return Number(cleaned)
  return /^\d{1,3}(\.\d{3})+$/.test(cleaned) ? Number(cleaned.replaceAll('.', '')) : null
}

/**
 * Paliers depuis des colonnes numérotées `section_n` / `price_n` (Makito). Le
 * premier palier part toujours de 1 pièce ; les colonnes à prix nul sont vides.
 * - `from` (prix produit) : `section_n` est le **seuil bas** du palier n
 *   (`-500, 500, 2000` = moins de 500, dès 500, dès 2000) ;
 * - `upTo` (prix de marquage) : `section_n` est la **borne haute** du palier n
 *   (`250, 500, 2000` = jusqu'à 250, 251-500, 501-2000).
 */
export function sectionPriceTiers(
  row: Record<string, unknown>,
  mode: 'from' | 'upTo',
  sections = 10
): NormalizedPriceTier[] {
  const tiers: NormalizedPriceTier[] = []
  let previousBound = 0
  for (let index = 1; index <= sections; index++) {
    const section = parseDecimal(row[`section_${index}`])
    const unitPrice = parseDecimal(row[`price_${index}`])
    if (section === null || unitPrice === null || unitPrice <= 0) continue
    const bound = Math.round(Math.abs(section))
    // Borne haute répétée (`500, 500`) : tranche vide, colonne ignorée.
    if (mode === 'upTo' && tiers.length > 0 && bound <= previousBound) continue
    const minQuantity = tiers.length === 0 ? 1 : nextTierStart(mode, bound, previousBound)
    previousBound = bound
    if (tiers.some((tier) => tier.minQuantity >= minQuantity)) continue
    tiers.push({ minQuantity, unitPrice })
  }
  return tiers
}

/**
 * Seuil bas d'un palier Makito qui n'est pas le premier : la section elle-même
 * en mode `from`, la borne haute du palier précédent + 1 en mode `upTo`.
 */
export function nextTierStart(mode: 'from' | 'upTo', bound: number, previousBound: number): number {
  if (mode === 'from') return bound
  return previousBound + 1
}

/**
 * Statut de stock d'une variante depuis la quantité du flux (`null` : inconnu).
 * Stock à zéro avec un réassort annoncé (`hasNextArrival`) : `on_order`.
 */
export function stockStatusFromQuantity(
  quantity: number | null,
  hasNextArrival = false
): ProductStockStatus | null {
  if (quantity === null) return null
  if (quantity > 0) return 'in_stock'
  return hasNextArrival ? 'on_order' : 'out_of_stock'
}

/** Chaîne nettoyée, `null` si vide. */
export function cleanString(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const trimmed = String(value).trim()
  return trimmed === '' ? null : trimmed
}

/** Chaîne nettoyée et tronquée à `max` caractères, `null` si vide. */
export function truncated(value: unknown, max: number): string | null {
  return cleanString(value)?.slice(0, max) ?? null
}

/**
 * Date calendaire `AAAA-MM-JJ` depuis une date ou un horodatage ISO
 * (`2026-03-01`, `2026-03-01T00:00:00Z`). `null` si vide, mal formée ou
 * inexistante (`2026-02-30`).
 */
export function isoDate(value: unknown): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/.exec(cleanString(value) ?? '')
  if (!match) return null
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  const exists = date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return exists ? `${match[1]}-${match[2]}-${match[3]}` : null
}

/**
 * Vrai si la date `AAAA-MM-JJ` tombe le jour de référence ou après. Une date
 * absente ou passée ne compte pas : un réassort périmé n'annonce plus rien.
 */
export function isUpcomingDate(date: string | null, today: string): boolean {
  return date !== null && date >= today
}

/** Date conventionnelle « sans échéance » des flux (Midocean : `9999-12-31`). */
export const OPEN_ENDED_DATE = '9999-12-31'

/**
 * Date `AAAA-MM-JJ` d'une échéance de flux : `null` si vide, invalide ou
 * « sans échéance » (`9999-12-31`), pour ne jamais afficher ni comparer une
 * date fictive.
 */
export function openEndedDate(value: unknown): string | null {
  const date = isoDate(value)
  return date === OPEN_ENDED_DATE ? null : date
}

/**
 * La plus proche (la plus ancienne) des dates `AAAA-MM-JJ` données ; les
 * valeurs absentes ou invalides sont ignorées. `null` sans aucune date.
 */
export function earliestDate(dates: ReadonlyArray<string | null | undefined>): string | null {
  const valid = dates.map(isoDate).filter((date): date is string => date !== null)
  return valid.sort()[0] ?? null
}

/**
 * SKU dont le prix net est déjà expiré au jour `today` (fin de validité
 * antérieure) : importés quand même, mais comptés et signalés au bilan.
 */
export function expiredPriceSkus(
  variants: ReadonlyArray<Pick<NormalizedVariant, 'sku' | 'priceValidUntil'>>,
  today: string
): string[] {
  return variants
    .filter((variant) => {
      const validUntil = openEndedDate(variant.priceValidUntil)
      return validUntil !== null && validUntil < today
    })
    .map((variant) => variant.sku)
}

/** Nombre arrondi à l'entier (colonnes `integer`), `null` si absent ou non fini. */
export function roundedInt(value: number | null): number | null {
  return value === null || !Number.isFinite(value) ? null : Math.round(value)
}

/**
 * Champs de fiche que seuls les flux les plus complets fournissent, à vide :
 * un connecteur les étale puis surcharge ceux dont il dispose.
 */
export function blankProductExtras(): NormalizedProductExtras {
  return {
    releasedAt: null,
    lengthMm: null,
    widthMm: null,
    heightMm: null,
    diameterMm: null,
    dimensionsRaw: null,
    netWeightG: null,
    capacityMl: null,
    gender: null,
    certificationLabels: [],
    documents: [],
    markingPriceValidUntil: null,
  }
}

/** Champs de déclinaison que seuls les flux les plus complets fournissent, à vide. */
export function blankVariantExtras(): NormalizedVariantExtras {
  return {
    colorGroupLabel: null,
    colorCode: null,
    pantone: null,
    sizeLabel: null,
    nextArrivalDate: null,
    nextArrivalQty: null,
    priceValidUntil: null,
  }
}

/** Champs de conditionnement que seuls les flux les plus complets fournissent, à vide. */
export function blankPackagingExtras(): NormalizedPackagingExtras {
  return { innerCartonQty: null, outerCartonVolumeM3: null }
}

/** Photos et gabarit d'une position de marquage, à vide. */
export function blankMarkingPositionExtras(): NormalizedMarkingPositionExtras {
  return { imageWithAreaUrl: null, imageWithoutAreaUrl: null, templateUrl: null }
}

/**
 * Caractéristiques physiques d'une fiche normalisée, prêtes pour les colonnes
 * de même nom de `products` (textes tronqués à la taille des colonnes).
 */
export function productSpecColumns(specs: NormalizedProductSpecs): NormalizedProductSpecs {
  return {
    lengthMm: roundedInt(specs.lengthMm),
    widthMm: roundedInt(specs.widthMm),
    heightMm: roundedInt(specs.heightMm),
    diameterMm: roundedInt(specs.diameterMm),
    dimensionsRaw: truncated(specs.dimensionsRaw, 255),
    netWeightG: roundedInt(specs.netWeightG),
    capacityMl: roundedInt(specs.capacityMl),
    gender: truncated(specs.gender, 50),
  }
}

/**
 * Champs de `product_variants` propres au flux (couleur brute, Pantone,
 * réassort, fin de validité du prix), tronqués à la taille des colonnes. Une
 * date invalide est écartée ; la quantité est arrondie à l'entier. La fin de
 * validité est toujours renseignée (`null` compris) : un import l'écrase.
 */
export function variantFeedFields(
  variant: Pick<NormalizedVariant, VariantFeedField>
): Pick<ProductVariantInput, VariantFeedField> {
  return {
    colorLabel: truncated(variant.colorLabel, 255),
    colorCode: truncated(variant.colorCode, 50),
    pantone: truncated(variant.pantone, 100),
    nextArrivalDate: isoDate(variant.nextArrivalDate),
    nextArrivalQty: roundedInt(variant.nextArrivalQty),
    priceValidUntil: openEndedDate(variant.priceValidUntil),
  }
}

/**
 * Conditionnement normalisé → colonnes de `product_packagings` (type tronqué,
 * entiers arrondis, volume décimal en chaîne). `null` si le flux ne renseigne aucun champ : la
 * ligne existante n'est alors pas touchée.
 */
export function packagingColumns(
  packaging: NormalizedPackaging | null
): SupplierPackagingColumns | null {
  if (!packaging || Object.values(packaging).every((value) => value === null)) return null
  const volume = packaging.outerCartonVolumeM3
  return {
    packageType: truncated(packaging.packageType, 100),
    unitGrossWeightG: roundedInt(packaging.unitGrossWeightG),
    innerCartonQty: roundedInt(packaging.innerCartonQty),
    outerCartonQty: roundedInt(packaging.outerCartonQty),
    outerCartonLengthMm: roundedInt(packaging.outerCartonLengthMm),
    outerCartonWidthMm: roundedInt(packaging.outerCartonWidthMm),
    outerCartonHeightMm: roundedInt(packaging.outerCartonHeightMm),
    outerCartonGrossWeightG: roundedInt(packaging.outerCartonGrossWeightG),
    outerCartonVolumeM3: volume === null ? null : String(volume),
  }
}

/** Centimètres → millimètres arrondis. */
export function cmToMm(value: unknown): number | null {
  const cm = parseDecimal(value)
  return cm === null || cm <= 0 ? null : Math.round(cm * 10)
}

/** Kilogrammes → grammes arrondis. */
export function kgToG(value: unknown): number | null {
  const kg = parseDecimal(value)
  return kg === null || kg <= 0 ? null : Math.round(kg * 1000)
}

/** Texte sans balise HTML (`cm<sup>2</sup>` → `cm2`), `null` si vide. */
export function stripHtml(value: unknown): string | null {
  return cleanString(cleanString(value)?.replace(/<[^>]+>/g, '') ?? null)
}

/** Millimètres par unité de longueur annoncée par un flux. */
const MM_PER_LENGTH_UNIT: Record<string, number> = { mm: 1, cm: 10, dm: 100, m: 1000 }

/** Millilitres par unité de contenance annoncée par un flux. */
const ML_PER_VOLUME_UNIT: Record<string, number> = { ml: 1, cl: 10, dl: 100, l: 1000 }

/**
 * Longueur → millimètres arrondis selon l'unité annoncée (`mm`, `cm`, `dm`,
 * `m`) ; centimètres sans unité ou avec une unité inconnue.
 */
export function lengthToMm(value: unknown, unit: unknown): number | null {
  const length = parseDecimal(value)
  if (length === null || length <= 0) return null
  return Math.round(length * (MM_PER_LENGTH_UNIT[cleanString(unit)?.toLowerCase() ?? 'cm'] ?? 10))
}

/**
 * Contenance → millilitres arrondis selon l'unité annoncée (`ml`, `cl`, `dl`,
 * `l`) ; millilitres sans unité. `null` avec une unité inconnue : on ne devine pas.
 */
export function volumeToMl(value: unknown, unit: unknown): number | null {
  const volume = parseDecimal(value)
  const factor = ML_PER_VOLUME_UNIT[cleanString(unit)?.toLowerCase() ?? 'ml']
  if (volume === null || volume <= 0 || factor === undefined) return null
  return Math.round(volume * factor)
}

/** Nombre arrondi à `decimals` décimales (somme de prix sans bruit flottant). */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round((value + Number.EPSILON) * factor) / factor
}

/** Poids → grammes arrondis selon l'unité annoncée (`kg`, sinon grammes). */
export function weightToGrams(value: unknown, unit: unknown): number | null {
  const weight = parseDecimal(value)
  if (weight === null || weight <= 0) return null
  return Math.round(cleanString(unit)?.toLowerCase() === 'kg' ? weight * 1000 : weight)
}

/** URL `http(s)` nettoyée, `null` si vide ou d'un autre schéma. */
export function httpUrl(value: unknown): string | null {
  const url = cleanString(value)
  return url !== null && /^https?:\/\//i.test(url) ? url : null
}

/** Filtre de valeurs renseignées (`.filter(isPresent)` affine le type). */
export function isPresent<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined
}

/**
 * Paliers triés par quantité de départ, dédoublonnés : pour une même quantité,
 * le dernier prix l'emporte.
 */
export function sortedPriceTiers(tiers: NormalizedPriceTier[]): NormalizedPriceTier[] {
  return [...new Map(tiers.map((tier) => [tier.minQuantity, tier.unitPrice]))]
    .sort(([a], [b]) => a - b)
    .map(([minQuantity, unitPrice]) => ({ minQuantity, unitPrice }))
}

/**
 * Index `clé → valeur` d'une liste. Les éléments sans clé ou sans valeur
 * (`null`) sont écartés ; pour une même clé, le dernier élément l'emporte.
 */
export function indexBy<T, V>(
  items: T[],
  keyOf: (item: T) => string | null,
  valueOf: (item: T) => V | null
): Map<string, V> {
  return new Map(
    items.flatMap((item): Array<[string, V]> => {
      const key = keyOf(item)
      const value = key === null ? null : valueOf(item)
      return key === null || value === null ? [] : [[key, value]]
    })
  )
}

/**
 * Regroupe les valeurs d'une liste par clé, dans l'ordre de la liste. Les
 * éléments sans clé ou sans valeur (`null`) sont écartés.
 */
export function groupBy<T, V>(
  items: T[],
  keyOf: (item: T) => string | null,
  valueOf: (item: T) => V | null
): Map<string, V[]> {
  return items.reduce((groups, item) => {
    const key = keyOf(item)
    const value = key === null ? null : valueOf(item)
    if (key === null || value === null) return groups
    const group = groups.get(key)
    if (group) group.push(value)
    else groups.set(key, [value])
    return groups
  }, new Map<string, V[]>())
}

/** Plus petite valeur par clé (`[clé, valeur]`). */
export function lowestByKey(entries: Array<readonly [string, number]>): Map<string, number> {
  return entries.reduce(
    (lowest, [key, value]) => lowest.set(key, Math.min(value, lowest.get(key) ?? value)),
    new Map<string, number>()
  )
}

/** Somme des valeurs par clé (`[clé, valeur]`). */
export function sumByKey(entries: Array<readonly [string, number]>): Map<string, number> {
  return entries.reduce(
    (sums, [key, value]) => sums.set(key, (sums.get(key) ?? 0) + value),
    new Map<string, number>()
  )
}

/** Garantit un tableau (les flux renvoient parfois un objet seul au lieu d'une liste). */
export function asArray<T>(value: T | T[] | null | undefined): T[] {
  if (value === null || value === undefined) return []
  return Array.isArray(value) ? value : [value]
}

/**
 * Masque les parties secrètes d'une URL avant de la journaliser :
 * - tout segment `feed_<…>_v3` qui n'est pas un code langue (`productfeed_fr_v3`
 *   reste lisible, `pricefeed_<code distributeur>_v3` est masqué quel que soit
 *   le format du code : UUID, tirets, longueur…) ;
 * - toute occurrence littérale des `secrets` fournis (valeurs de `.env`) ;
 * - toute query string.
 */
export function redactUrl(url: string, secrets: Array<string | null | undefined> = []): string {
  let redacted = url
  for (const secret of secrets) {
    if (secret && secret.length >= 4) redacted = redacted.split(secret).join('***')
  }
  return redacted
    .replace(/(feed_)(?![a-z]{2}_v3)[^/?#]+?(_v3)/gi, '$1***$2')
    .replace(/\?.*$/, '?***')
}

/**
 * Taille au-delà du plafond ? Une taille inconnue (`NaN`, en-tête absent) ou
 * un plafond absent ne dépassent jamais.
 */
export function exceedsMaxBytes(size: number, maxBytes?: number): boolean {
  if (maxBytes === undefined || !Number.isFinite(size)) return false
  return size > maxBytes
}

/**
 * Grille de prix d'une fiche à partir des grilles de ses déclinaisons : la
 * grille **complète** de la déclinaison la moins chère (prix d'appel le plus
 * bas, puis prix au plus grand palier le plus bas). On ne mélange jamais les
 * paliers de grilles différentes : un minimum palier par palier sur des
 * grilles aux seuils différents donnerait une grille incohérente (prix qui
 * remonte avec la quantité). Les déclinaisons dont la grille diffère gardent
 * leurs propres paliers (`SupplierCatalogueImporter`).
 */
export function cheapestPriceGrid(grids: NormalizedPriceTier[][]): NormalizedPriceTier[] {
  let best: NormalizedPriceTier[] = []
  for (const grid of grids) {
    if (grid.length === 0) continue
    const sorted = [...grid].sort((a, b) => a.minQuantity - b.minQuantity)
    if (best.length === 0) {
      best = sorted
      continue
    }
    const entry = sorted[0].unitPrice - best[0].unitPrice
    const volume = sorted[sorted.length - 1].unitPrice - best[best.length - 1].unitPrice
    if (entry < 0 || (entry === 0 && volume < 0)) best = sorted
  }
  return best.map((tier) => ({ ...tier }))
}

/**
 * Libellé normalisé pour le rapprochement de référentiels : minuscules, sans
 * accents, ponctuation remplacée par des espaces, espaces compactés.
 */
export function normalizeLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/**
 * Codes pays des flux (ISO-2, ISO-3 ou libellés courants) → ISO-2, `null` si
 * inconnu. PF Concept utilise par exemple `PRC` pour la Chine.
 */
const COUNTRY_ALIASES: Record<string, string> = {
  PRC: 'CN',
  CHN: 'CN',
  CHINA: 'CN',
  CHINE: 'CN',
  FRA: 'FR',
  FRANCE: 'FR',
  DEU: 'DE',
  GER: 'DE',
  ALLEMAGNE: 'DE',
  GERMANY: 'DE',
  ITA: 'IT',
  ITALIE: 'IT',
  ITALY: 'IT',
  ESP: 'ES',
  ESPAGNE: 'ES',
  SPAIN: 'ES',
  POL: 'PL',
  POLOGNE: 'PL',
  POLAND: 'PL',
  NLD: 'NL',
  GBR: 'GB',
  UK: 'GB',
  PRT: 'PT',
  PORTUGAL: 'PT',
  IND: 'IN',
  INDE: 'IN',
  INDIA: 'IN',
  VNM: 'VN',
  TUR: 'TR',
  TURQUIE: 'TR',
  BGD: 'BD',
  PAK: 'PK',
  TWN: 'TW',
  HKG: 'HK',
  USA: 'US',
  ESPANA: 'ES',
  ITALIA: 'IT',
  ALEMANIA: 'DE',
  FRANCIA: 'FR',
  POLONIA: 'PL',
  TURQUIA: 'TR',
  TURKEY: 'TR',
  BANGLADESH: 'BD',
  PAKISTAN: 'PK',
  VIETNAM: 'VN',
  INDONESIA: 'ID',
  MONGOLIA: 'MN',
  TAIWAN: 'TW',
  THAILAND: 'TH',
  TAILANDIA: 'TH',
  CAMBODIA: 'KH',
  CAMBOYA: 'KH',
  MALAYSIA: 'MY',
  MALASIA: 'MY',
  NETHERLANDS: 'NL',
  BELGIUM: 'BE',
  AUSTRIA: 'AT',
  CZECHREPUBLIC: 'CZ',
}

export function normalizeCountry(value: unknown): string | null {
  const raw = cleanString(value)
  if (!raw) return null
  const upper = normalizeLabel(raw).toUpperCase().replace(/\s/g, '')
  if (COUNTRY_ALIASES[upper]) return COUNTRY_ALIASES[upper]
  return /^[A-Z]{2}$/.test(upper) ? upper : null
}

/** Signatures binaires (octets attendus à une position) des images de flux acceptées. */
const FEED_IMAGE_SIGNATURES: FeedImageSignature[] = [
  { mimeType: 'image/jpeg', parts: [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }] },
  {
    mimeType: 'image/png',
    parts: [{ offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] }],
  },
  { mimeType: 'image/gif', parts: [{ offset: 0, bytes: [0x47, 0x49, 0x46, 0x38] }] },
  {
    mimeType: 'image/webp',
    parts: [
      { offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] },
      { offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] },
    ],
  },
]

/**
 * Type MIME d'une image acceptée reconnu à ses premiers octets (JPEG, PNG, GIF,
 * WebP) ; `null` sinon.
 */
export function sniffFeedImageMimeType(content: Uint8Array): string | null {
  const matches = (part: FeedImageSignaturePart) =>
    part.bytes.every((byte, index) => content[part.offset + index] === byte)
  const signature = FEED_IMAGE_SIGNATURES.find((candidate) => candidate.parts.every(matches))
  return signature?.mimeType ?? null
}

/**
 * Type d'une image téléchargée : le type annoncé s'il est accepté, sinon celui
 * reconnu au contenu (certains fournisseurs, dont Midocean, servent leurs photos
 * en `application/octet-stream`) ; `null` si ce n'est pas une image acceptée.
 */
export function feedImageType(declaredMimeType: string, content: Uint8Array): FeedImageType | null {
  const declared = declaredMimeType.split(';')[0].trim().toLowerCase()
  const mimeType = FEED_IMAGE_EXTENSIONS[declared] ? declared : sniffFeedImageMimeType(content)
  if (mimeType === null) return null
  return { mimeType, extension: FEED_IMAGE_EXTENSIONS[mimeType] }
}

/**
 * Objets Cellar copiés pour une fiche avant son écriture, à libérer si elle
 * échoue : galerie (y compris les images réutilisées : `discard` ne supprime
 * que ce qui n'est référencé par rien), photos de zones et documents neufs.
 */
export function downloadedObjectIds(downloads: SupplierProductDownloads): number[] {
  return [
    ...(downloads.images ?? []).map((image) => image.storageObjectId),
    ...(downloads.markingImages?.freshStorageObjectIds ?? []),
    ...(downloads.documents?.freshStorageObjectIds ?? []),
  ]
}

/**
 * Liste de connecteurs saisie en ligne de commande (`passot,makito`) : clés
 * reconnues sans doublon, casse et espaces ignorés, et valeurs inconnues à part.
 */
export function parseSupplierKeyList(value: string): SupplierFeedKeyList {
  const entries = [
    ...new Set(
      value
        .split(',')
        .map((entry) => entry.trim().toLowerCase())
        .filter((entry) => entry !== '')
    ),
  ]
  const isKey = (entry: string): entry is SupplierFeedKey =>
    (SUPPLIER_FEED_KEYS as readonly string[]).includes(entry)
  return {
    keys: entries.filter(isKey),
    unknown: entries.filter((entry) => !isKey(entry)),
  }
}
