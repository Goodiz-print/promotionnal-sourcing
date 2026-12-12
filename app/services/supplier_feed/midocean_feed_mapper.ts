/**
 * Midocean : traduction d'une fiche `products/2.0` (`master_code`) en
 * `NormalizedProduct`. Fonctions pures, alimentées par l'index des flux
 * annexes (`midocean_feed_index.ts`).
 */
import { nodeList } from '#services/supplier_feed/feed_tree'
import {
  cheapestPriceGrid,
  cleanString,
  httpUrl,
  isPresent,
  isoDate,
  lengthToMm,
  normalizeCountry,
  parseDecimal,
  parsePositiveInt,
  roundTo,
  stripHtml,
  volumeToMl,
  weightToGrams,
} from '#shared/helpers/supplier_feed'
import type {
  NormalizedDocument,
  NormalizedImage,
  NormalizedMarkingPosition,
  NormalizedMarkingTechnique,
  NormalizedPackaging,
  NormalizedPriceTier,
  NormalizedProduct,
  NormalizedProductSpecs,
  NormalizedVariant,
} from '#shared/types/supplier_feed'
import type {
  MidoceanCatalogueIndex,
  MidoceanDigitalAsset,
  MidoceanDocumentKind,
  MidoceanMarkingContext,
  MidoceanPrintPosition,
  MidoceanPrintPositionImage,
  MidoceanPrintPriceRange,
  MidoceanPrintProduct,
  MidoceanPrintTechnique,
  MidoceanProduct,
  MidoceanTechniquePricing,
  MidoceanVariant,
} from '#shared/types/supplier_feed_midocean'

/**
 * Ordre des images d'une déclinaison : la face, l'ambiance, l'exemple marqué,
 * puis les autres vues. Un `subtype` inconnu passe en dernier, dans l'ordre du flux.
 */
const IMAGE_ORDER = [
  'item_picture_front',
  'item_ambiant_picture',
  'item_picture_printed',
  'item_picture_back',
  'item_picture_side',
  'item_picture_top',
  'item_picture_open',
  'item_detail_picture',
  'item_picture_1',
  'item_picture_2',
  'item_picture_3',
  'item_picture_4',
  'item_picture_5',
  'item_picture_6',
  'item_picture_7',
  'item_picture_box',
]

const IMAGE_ROLES: Record<string, NormalizedImage['role']> = {
  item_ambiant_picture: 'lifestyle',
  item_picture_printed: 'marked',
}

const certificate = (name: string, certification?: string): MidoceanDocumentKind => ({
  type: 'certificate',
  name,
  certification,
})

/**
 * Documents PDF d'une fiche par `subtype`. Une certification n'est rattachée
 * que si le document l'atteste sans ambiguïté ; les autres PDF restent de
 * simples documents. Un `subtype` inconnu devient un document `other` sans nom.
 */
const DOCUMENT_KINDS: Record<string, MidoceanDocumentKind> = {
  'fsc_certificate': certificate('Certificat FSC', 'FSC'),
  'gots_certificate': certificate('Certificat GOTS', 'GOTS'),
  'ocs_certificate': certificate('Certificat OCS', 'OCS'),
  'grs_certificate': certificate('Certificat GRS', 'GRS'),
  'oeko-tex_certificate': certificate('Certificat OEKO-TEX', 'OEKO-TEX'),
  'peta_certificate': certificate('Certificat PETA'),
  'test_reach': certificate('Test REACH', 'REACH'),
  'test_rohs': certificate('Test RoHS', 'RoHS'),
  'test_toys': certificate('Test jouets (EN 71)', 'EN71'),
  'test_emc': certificate('Test CEM'),
  'test_lowvolt': certificate('Test basse tension'),
  'test_red_rtte': certificate('Test RED'),
  'test_fca': certificate('Test FCA (contact alimentaire)'),
  'test_ppe': certificate('Test EPI'),
  'test_cosmetic': certificate('Test cosmétique'),
  'test_dishwasher': certificate('Test lave-vaisselle'),
  'test_performance': certificate('Test de performance'),
  'test_various': certificate('Tests divers'),
  'declaration_of_conformity': certificate('Déclaration de conformité'),
  'declaration_of_sustainability': certificate('Déclaration de durabilité'),
  'test_battery': { type: 'safety', name: 'Test batterie' },
  'test_un38_3': { type: 'safety', name: 'Test UN 38.3' },
  'size_chart': { type: 'spec_sheet', name: 'Guide des tailles' },
  'manual': { type: 'other', name: 'Notice' },
}

const UNKNOWN_DOCUMENT: MidoceanDocumentKind = { type: 'other', name: null }

const LIFECYCLE_STATUSES: Record<string, NormalizedProduct['lifecycleStatus']> = {
  NEW: 'new',
  OUTLET: 'end_of_series',
}

/** Rang d'une image dans la galerie d'une déclinaison (`IMAGE_ORDER`). */
export function midoceanImageRank(subtype: string | null): number {
  const rank = IMAGE_ORDER.indexOf(subtype ?? '')
  return rank === -1 ? IMAGE_ORDER.length : rank
}

/**
 * Images d'une déclinaison (`digital_assets` de type `image`), en haute
 * résolution (`url_highress`, sinon `url`), dans l'ordre de `IMAGE_ORDER`.
 */
export function midoceanImages(assets: unknown): NormalizedImage[] {
  return nodeList<MidoceanDigitalAsset>(assets)
    .filter((asset) => cleanString(asset.type) === 'image')
    .flatMap((asset) => {
      const url = httpUrl(asset.url_highress) ?? httpUrl(asset.url)
      return url === null ? [] : [{ url, subtype: cleanString(asset.subtype) }]
    })
    .sort((a, b) => midoceanImageRank(a.subtype) - midoceanImageRank(b.subtype))
    .map(({ url, subtype }) => ({ url, role: IMAGE_ROLES[subtype ?? ''] ?? ('view' as const) }))
}

/** Galerie de la fiche : les images de la première déclinaison illustrée, la première principale. */
export function midoceanGallery(variants: NormalizedVariant[]): NormalizedImage[] {
  const images = variants.map((variant) => variant.images).find((list) => list.length > 0) ?? []
  return images.map((image, position) =>
    position === 0 ? { ...image, role: 'primary' as const } : image
  )
}

/** Nature d'un `digital_asset` de type `document` ; `null` pour une image ou sans URL. */
export function midoceanDocumentKind(asset: MidoceanDigitalAsset): MidoceanDocumentKind | null {
  if (cleanString(asset.type) !== 'document' || httpUrl(asset.url) === null) return null
  return DOCUMENT_KINDS[cleanString(asset.subtype) ?? ''] ?? UNKNOWN_DOCUMENT
}

/** Documents PDF d'une fiche, dédoublonnés par URL. */
export function midoceanDocuments(assets: unknown): NormalizedDocument[] {
  const documents = nodeList<MidoceanDigitalAsset>(assets).flatMap((asset) => {
    const kind = midoceanDocumentKind(asset)
    return kind === null ? [] : [{ url: asset.url as string, type: kind.type, name: kind.name }]
  })
  return [...new Map(documents.map((document) => [document.url, document])).values()]
}

/** Certifications attestées sans ambiguïté par les documents d'une fiche, sans doublon. */
export function midoceanCertificationLabels(assets: unknown): string[] {
  const labels = nodeList<MidoceanDigitalAsset>(assets)
    .map((asset) => midoceanDocumentKind(asset)?.certification)
    .filter(isPresent)
  return [...new Set(labels)]
}

/** Référence Pantone d'une déclinaison ; `SKIP` (multicolore, sans référence) est écarté. */
export function midoceanPantone(value: unknown): string | null {
  const pantone = cleanString(value)
  return pantone?.toUpperCase() === 'SKIP' ? null : pantone
}

/**
 * Déclinaison (`sku`) : couleur, taille, GTIN, stock et réassort, prix et leur
 * fin de validité, images.
 */
export function midoceanVariant(
  variant: MidoceanVariant,
  index: MidoceanCatalogueIndex
): NormalizedVariant {
  const sku = cleanString(variant.sku) ?? ''
  const stock = index.stock.get(sku)
  const price = index.prices.get(sku)
  return {
    sku,
    colorLabel: cleanString(variant.color_description),
    colorGroupLabel: cleanString(variant.color_group),
    colorCode: cleanString(variant.color_code),
    pantone: midoceanPantone(variant.pms_color),
    sizeLabel: cleanString(variant.size_textile),
    gtin: cleanString(variant.gtin),
    stockQuantity: stock ? stock.quantity : null,
    nextArrivalDate: stock ? stock.nextArrivalDate : null,
    nextArrivalQty: stock ? stock.nextArrivalQty : null,
    priceTiers: price?.tiers ?? [],
    priceValidUntil: price?.validUntil ?? null,
    images: midoceanImages(variant.digital_assets),
  }
}

/**
 * Statut de la fiche d'après `plc_status_description` de ses déclinaisons :
 * toutes `NEW` → nouveauté, toutes `OUTLET` → fin de série, sinon (y compris
 * un mélange) standard.
 */
export function midoceanLifecycleStatus(
  variants: MidoceanVariant[]
): NormalizedProduct['lifecycleStatus'] {
  const statuses = new Set(
    variants.map(
      (variant) =>
        LIFECYCLE_STATUSES[cleanString(variant.plc_status_description)?.toUpperCase() ?? ''] ??
        'active'
    )
  )
  const [status] = statuses
  return statuses.size === 1 ? status : 'active'
}

/** Date de sortie de la fiche : la plus ancienne `release_date` de ses déclinaisons. */
export function midoceanReleasedAt(variants: MidoceanVariant[]): string | null {
  const dates = variants.map((variant) => isoDate(variant.release_date)).filter(isPresent)
  return dates.sort()[0] ?? null
}

/** Catégorie brute « niveau 1 > niveau 2 > niveau 3 » d'une déclinaison. */
export function midoceanCategory(variant: MidoceanVariant): string | null {
  const levels = [variant.category_level1, variant.category_level2, variant.category_level3]
  return levels.map(cleanString).filter(isPresent).join(' > ') || null
}

/** Nom de la fiche : désignation (« Mug 250 ml ») suivie du nom de modèle (« CLAUS »). */
export function midoceanName(product: MidoceanProduct): string {
  const parts = [product.short_description, product.product_name].map(cleanString)
  return parts.filter(isPresent).join(' ') || (cleanString(product.master_code) ?? '')
}

/** Code douanier (« 6912 0025 ») réduit à ses chiffres, 10 au plus. */
export function midoceanHsCode(value: unknown): string | null {
  return cleanString(value)?.replace(/\D/g, '').slice(0, 10) || null
}

/** Dimensions (cm → mm), poids net (kg → g), contenance (ml) et genre d'une fiche. */
export function midoceanSpecs(product: MidoceanProduct): NormalizedProductSpecs {
  return {
    lengthMm: lengthToMm(product.length, product.length_unit),
    widthMm: lengthToMm(product.width, product.width_unit),
    heightMm: lengthToMm(product.height, product.height_unit),
    diameterMm: lengthToMm(product.diameter, product.diameter_unit),
    dimensionsRaw: cleanString(product.dimensions),
    netWeightG: weightToGrams(product.net_weight, product.net_weight_unit ?? 'kg'),
    capacityMl: volumeToMl(product.liquid_volume, product.liquid_volume_unit),
    gender: cleanString(product.gender),
  }
}

/** Dimensions du carton maître (annoncées en mètres) en millimètres. */
export function midoceanCartonMm(
  product: MidoceanProduct
): Pick<NormalizedPackaging, 'outerCartonLengthMm' | 'outerCartonWidthMm' | 'outerCartonHeightMm'> {
  return {
    outerCartonLengthMm: lengthToMm(product.carton_length, product.carton_length_unit ?? 'm'),
    outerCartonWidthMm: lengthToMm(product.carton_width, product.carton_width_unit ?? 'm'),
    outerCartonHeightMm: lengthToMm(product.carton_height, product.carton_height_unit ?? 'm'),
  }
}

/**
 * Conditionnement : emballage après marquage, poids brut d'une pièce, cartons
 * intérieur et maître (dimensions, poids brut, volume en m³).
 */
export function midoceanPackaging(product: MidoceanProduct): NormalizedPackaging {
  const volume = parseDecimal(product.carton_volume)
  return {
    packageType: cleanString(product.packaging_after_printing)?.replace(/\s+/g, ' ') ?? null,
    unitGrossWeightG: weightToGrams(product.gross_weight, product.gross_weight_unit ?? 'kg'),
    innerCartonQty: parsePositiveInt(product.inner_carton_quantity),
    outerCartonQty: parsePositiveInt(product.outer_carton_quantity),
    ...midoceanCartonMm(product),
    outerCartonGrossWeightG: weightToGrams(
      product.carton_gross_weight,
      product.carton_gross_weight_unit ?? 'kg'
    ),
    outerCartonVolumeM3: volume !== null && volume > 0 ? volume : null,
  }
}

/**
 * Surface maximale d'une position en cm² (largeur × hauteur, y compris pour
 * une ellipse ou un polygone : rectangle englobant). `null` sans dimensions.
 */
export function midoceanPrintAreaCm2(position: MidoceanPrintPosition): number | null {
  const unit = position.print_size_unit ?? 'mm'
  const width = lengthToMm(position.max_print_size_width, unit)
  const height = lengthToMm(position.max_print_size_height, unit)
  return width !== null && height !== null ? (width * height) / 100 : null
}

/**
 * Tranche de surface d'une technique pour une position : la première (par
 * surface croissante) dont la borne haute couvre la surface, sinon la
 * dernière (tranche unique « 0-0 » des prix sans surface, surface hors
 * grille). Surface inconnue : la plus petite tranche (prix d'appel).
 */
export function midoceanPriceRange(
  ranges: MidoceanPrintPriceRange[],
  areaCm2: number | null
): MidoceanPrintPriceRange | null {
  if (areaCm2 === null) return ranges[0] ?? null
  return ranges.find((range) => areaCm2 <= range.areaTo) ?? ranges.at(-1) ?? null
}

/**
 * Paliers d'une technique sur une position : grille une couleur / une
 * position de sa tranche de surface, majorée à chaque palier du prix de
 * manutention de la fiche.
 */
export function midoceanMarkingTiers(
  pricing: MidoceanTechniquePricing | undefined,
  context: MidoceanMarkingContext
): NormalizedPriceTier[] {
  const range = midoceanPriceRange(pricing?.ranges ?? [], context.areaCm2)
  return (range?.tiers ?? []).map((tier) => ({
    minQuantity: tier.minQuantity,
    unitPrice: roundTo(tier.unitPrice + context.manipulationPrice, 4),
  }))
}

/**
 * Technique d'une position : libellé traduit (identifiant à défaut), nombre
 * maximal de couleurs (« 0 » = quadrichromie → `null`), frais fixes et paliers.
 * `null` sans identifiant.
 */
export function midoceanMarkingTechnique(
  technique: MidoceanPrintTechnique,
  context: MidoceanMarkingContext
): NormalizedMarkingTechnique | null {
  const id = cleanString(technique.id)
  if (id === null) return null
  const pricing = context.index.techniquePrices.get(id)
  return {
    label: context.index.techniqueLabels.get(id) ?? id,
    maxColors: parsePositiveInt(technique.max_colours),
    setupCharge: pricing ? pricing.setupCharge : null,
    isDefault: technique.default === true,
    priceTiers: midoceanMarkingTiers(pricing, context),
  }
}

/**
 * Photos d'une position (zone dessinée, puis sans zone) : celles de la
 * première couleur qui en fournit.
 */
export function midoceanPositionImages(
  images: unknown
): Pick<NormalizedMarkingPosition, 'imageWithAreaUrl' | 'imageWithoutAreaUrl'> {
  const candidates = nodeList<MidoceanPrintPositionImage>(images).map((image) => ({
    imageWithAreaUrl: httpUrl(image.print_position_image_with_area),
    imageWithoutAreaUrl: httpUrl(image.print_position_image_blank),
  }))
  const illustrated = candidates.find(
    (image) => image.imageWithAreaUrl !== null || image.imageWithoutAreaUrl !== null
  )
  return illustrated ?? { imageWithAreaUrl: null, imageWithoutAreaUrl: null }
}

/** Position de marquage et ses techniques ; `null` si aucune n'est exploitable. */
export function midoceanMarkingPosition(
  position: MidoceanPrintPosition,
  print: MidoceanPrintProduct,
  index: MidoceanCatalogueIndex
): NormalizedMarkingPosition | null {
  const context: MidoceanMarkingContext = {
    index,
    areaCm2: midoceanPrintAreaCm2(position),
    manipulationPrice:
      index.manipulationPrices.get(cleanString(print.print_manipulation) ?? '') ?? 0,
  }
  const techniques = nodeList<MidoceanPrintTechnique>(position.printing_techniques)
    .map((technique) => midoceanMarkingTechnique(technique, context))
    .filter(isPresent)
  if (techniques.length === 0) return null
  const unit = position.print_size_unit ?? 'mm'
  return {
    name: cleanString(position.position_id) ?? 'Zone',
    maxWidthMm: lengthToMm(position.max_print_size_width, unit),
    maxHeightMm: lengthToMm(position.max_print_size_height, unit),
    ...midoceanPositionImages(position.images),
    templateUrl: httpUrl(print.print_template),
    techniques,
  }
}

/** Positions de marquage d'une fiche (`printdata`), vide sans marquage connu. */
export function midoceanMarkingPositions(
  print: MidoceanPrintProduct | undefined,
  index: MidoceanCatalogueIndex
): NormalizedMarkingPosition[] {
  if (!print) return []
  return nodeList<MidoceanPrintPosition>(print.printing_positions)
    .map((position) => midoceanMarkingPosition(position, print, index))
    .filter(isPresent)
}

/** Textes et identité de la fiche : nom, description, marque, douane, origine, matière. */
export function midoceanIdentity(
  product: MidoceanProduct
): Pick<
  NormalizedProduct,
  | 'externalId'
  | 'name'
  | 'description'
  | 'keywords'
  | 'brand'
  | 'hsCode'
  | 'originCountry'
  | 'materialLabels'
> {
  return {
    externalId: cleanString(product.master_code) ?? '',
    name: midoceanName(product),
    // La description commerciale reprend la description longue et la complète (licence FSC…).
    description: stripHtml(product.commercial_description) ?? stripHtml(product.long_description),
    keywords: [],
    brand: cleanString(product.brand),
    hsCode: midoceanHsCode(product.commodity_code),
    originCountry: normalizeCountry(product.country_of_origin),
    materialLabels: [cleanString(product.material)].filter(isPresent),
  }
}

/**
 * Fiche (`master_code`) et ses déclinaisons (`variants[].sku`). Catégorie et
 * galerie viennent de la première déclinaison ; statut et date de sortie de
 * toutes ; documents de la fiche et de ses déclinaisons.
 */
export function normalizeMidoceanProduct(
  product: MidoceanProduct,
  index: MidoceanCatalogueIndex
): NormalizedProduct {
  const identity = midoceanIdentity(product)
  const rawVariants = nodeList<MidoceanVariant>(product.variants)
  const variants = rawVariants.map((variant) => midoceanVariant(variant, index))
  const assets = [product, ...rawVariants].flatMap((node) => nodeList(node.digital_assets))
  return {
    ...identity,
    ...midoceanSpecs(product),
    releasedAt: midoceanReleasedAt(rawVariants),
    certificationLabels: midoceanCertificationLabels(assets),
    documents: midoceanDocuments(assets),
    categoryRaw: midoceanCategory(rawVariants[0] ?? {}),
    lifecycleStatus: midoceanLifecycleStatus(rawVariants),
    leadTimeDays: null,
    videoUrl: null,
    currency: index.currency,
    priceTiers: cheapestPriceGrid(variants.map((variant) => variant.priceTiers)),
    variants,
    images: midoceanGallery(variants),
    markingPositions: midoceanMarkingPositions(index.printData.get(identity.externalId), index),
    markingPriceValidUntil: index.markingPriceValidUntil,
    packaging: midoceanPackaging(product),
  }
}
