import type { ProductDocumentType } from './document.js'
import type { NormalizedPriceTier, SupplierFeedLocale } from './supplier_feed.js'

/**
 * Midocean : formes brutes des cinq flux de l'API (`api.midocean.com/gateway`),
 * relevées sur le flux réel, et index qu'en tire le connecteur. Tout champ peut
 * manquer ou valoir `null` : les fonctions de `midocean_feed_*.ts` le tolèrent.
 * Voir `docs/supplier-feeds.md`.
 */

/** Valeur textuelle d'un flux Midocean (nombres compris : « 0.345 », « 12 »). */
export type MidoceanText = string | null

/** Document PDF d'une fiche ou image d'une déclinaison (`digital_assets[]`). */
export interface MidoceanDigitalAsset {
  url?: MidoceanText
  /** Image d'origine, non redimensionnée (images seulement). */
  url_highress?: MidoceanText
  /** `document` ou `image`. */
  type?: MidoceanText
  /** `item_picture_front`, `item_ambiant_picture`, `fsc_certificate`, `test_reach`… */
  subtype?: MidoceanText
}

/** `products/2.0` : déclinaison (couleur, taille) d'une fiche. */
export interface MidoceanVariant {
  variant_id?: MidoceanText
  sku?: MidoceanText
  release_date?: MidoceanText
  discontinued_date?: MidoceanText
  product_proposition_category?: MidoceanText
  category_level1?: MidoceanText
  category_level2?: MidoceanText
  category_level3?: MidoceanText
  color_description?: MidoceanText
  color_group?: MidoceanText
  color_code?: MidoceanText
  pms_color?: MidoceanText
  plc_status?: MidoceanText
  /** `COLLECTION`, `NEW` ou `OUTLET`. */
  plc_status_description?: MidoceanText
  gtin?: MidoceanText
  /** `XXS` … `5XL`, absent hors textile. */
  size_textile?: MidoceanText
  digital_assets?: MidoceanDigitalAsset[] | null
}

/** Niveau de catégorie d'une déclinaison (comparé entre déclinaisons d'une fiche). */
export type MidoceanCategoryLevel = 'category_level1' | 'category_level2' | 'category_level3'

/** `products/2.0` : fiche (`master_code`). Longueurs en cm, poids en kg, carton en m. */
export interface MidoceanProduct {
  master_code?: MidoceanText
  master_id?: MidoceanText
  type_of_products?: MidoceanText
  commodity_code?: MidoceanText
  number_of_print_positions?: MidoceanText
  country_of_origin?: MidoceanText
  brand?: MidoceanText
  product_name?: MidoceanText
  category_code?: MidoceanText
  product_class?: MidoceanText
  /** Texte libre (« Ø8X10 CM »). */
  dimensions?: MidoceanText
  length?: MidoceanText
  length_unit?: MidoceanText
  width?: MidoceanText
  width_unit?: MidoceanText
  height?: MidoceanText
  height_unit?: MidoceanText
  diameter?: MidoceanText
  diameter_unit?: MidoceanText
  volume?: MidoceanText
  volume_unit?: MidoceanText
  gross_weight?: MidoceanText
  gross_weight_unit?: MidoceanText
  net_weight?: MidoceanText
  net_weight_unit?: MidoceanText
  inner_carton_quantity?: MidoceanText
  outer_carton_quantity?: MidoceanText
  carton_length?: MidoceanText
  carton_length_unit?: MidoceanText
  carton_width?: MidoceanText
  carton_width_unit?: MidoceanText
  carton_height?: MidoceanText
  carton_height_unit?: MidoceanText
  carton_volume?: MidoceanText
  carton_volume_unit?: MidoceanText
  carton_gross_weight?: MidoceanText
  carton_gross_weight_unit?: MidoceanText
  timestamp?: MidoceanText
  digital_assets?: MidoceanDigitalAsset[] | null
  short_description?: MidoceanText
  long_description?: MidoceanText
  commercial_description?: MidoceanText
  gender?: MidoceanText
  material?: MidoceanText
  packaging_after_printing?: MidoceanText
  printable?: MidoceanText
  themes?: MidoceanText
  liquid_volume?: MidoceanText
  liquid_volume_unit?: MidoceanText
  top_seller?: MidoceanText
  sleeve?: MidoceanText
  neck?: MidoceanText
  details_textile?: MidoceanText
  variants?: MidoceanVariant[] | null
}

/** `printdata/1.0` : libellés d'une technique, un objet par langue (`[{ fr: … }, { en: … }]`). */
export interface MidoceanTechniqueDescription {
  id?: MidoceanText
  name?: Array<Record<string, MidoceanText>> | null
}

/** `printdata/1.0` : technique proposée sur une position. */
export interface MidoceanPrintTechnique {
  id?: MidoceanText
  default?: boolean | null
  /** Nombre maximal de couleurs ; « 0 » = quadrichromie. */
  max_colours?: MidoceanText
}

/** `printdata/1.0` : photos d'une position pour une couleur de déclinaison. */
export interface MidoceanPrintPositionImage {
  print_position_image_blank?: MidoceanText
  print_position_image_with_area?: MidoceanText
  variant_color?: MidoceanText
}

/** `printdata/1.0` : position de marquage, tailles en `print_size_unit` (mm). */
export interface MidoceanPrintPosition {
  position_id?: MidoceanText
  print_size_unit?: MidoceanText
  max_print_size_width?: number | null
  max_print_size_height?: number | null
  rotation?: number | null
  /** `Rectangle`, `Ellipse` ou `Polygon`. */
  print_position_type?: MidoceanText
  category?: MidoceanText
  distance_of_mirror_position?: number | null
  points?: unknown[] | null
  printing_techniques?: MidoceanPrintTechnique[] | null
  images?: MidoceanPrintPositionImage[] | null
}

/** `printdata/1.0` : marquage d'une fiche (`master_code`). */
export interface MidoceanPrintProduct {
  master_code?: MidoceanText
  master_id?: MidoceanText
  item_color_numbers?: string[] | null
  /** Code de manutention (`A` … `E`, `Z`), `null` si aucune. */
  print_manipulation?: MidoceanText
  /** Gabarit PDF de la fiche. */
  print_template?: MidoceanText
  printing_positions?: MidoceanPrintPosition[] | null
}

export interface MidoceanPrintDataFeed {
  printing_technique_descriptions?: MidoceanTechniqueDescription[] | null
  products?: MidoceanPrintProduct[] | null
}

/** `stock/2.0` : `first_arrival_*` = prochain réassort, `next_arrival_*` = le suivant. */
export interface MidoceanStockRow {
  sku?: MidoceanText
  qty?: number | null
  first_arrival_date?: MidoceanText
  first_arrival_qty?: number | null
  next_arrival_date?: MidoceanText
  next_arrival_qty?: number | null
}

export interface MidoceanStockFeed {
  modified_at?: MidoceanText
  stock?: MidoceanStockRow[] | null
}

/** Palier d'un prix : quantité à points de milliers (« 1.000 »), prix à virgule (« 0,45 »). */
export interface MidoceanScale {
  minimum_quantity?: MidoceanText
  price?: MidoceanText
  /** Prix de marquage d'une couleur supplémentaire. */
  next_price?: MidoceanText
}

/** `pricelist/2.0` : prix net d'un SKU, paliers `scale` sur quelques dizaines de SKU. */
export interface MidoceanPriceRow {
  sku?: MidoceanText
  variant_id?: MidoceanText
  price?: MidoceanText
  /**
   * Fin de validité du prix (`AAAA-MM-JJ`) ; `9999-12-31` = sans échéance.
   * **À confirmer sur le flux réel** : varie-t-elle d'un SKU à l'autre ?
   * (`node ace supplier:feed-keys midocean`).
   */
  valid_until?: MidoceanText
  scale?: MidoceanScale[] | null
}

export interface MidoceanPriceFeed {
  currency?: MidoceanText
  date?: MidoceanText
  price?: MidoceanPriceRow[] | null
}

/** `printpricelist/2.0` : tranche de surface (cm²) d'une technique et ses paliers. */
export interface MidoceanPrintVarCost {
  range_id?: MidoceanText
  area_from?: MidoceanText
  area_to?: MidoceanText
  scales?: MidoceanScale[] | null
}

/** `printpricelist/2.0` : prix d'une technique. */
export interface MidoceanPrintTechniquePrice {
  id?: MidoceanText
  description?: MidoceanText
  /** `NumberOfPositions`, `NumberOfColours`, `AreaRange`, `ColourAreaRange` ou `Area`. */
  pricing_type?: MidoceanText
  setup?: MidoceanText
  setup_repeat?: MidoceanText
  next_colour_cost_indicator?: MidoceanText
  var_costs?: MidoceanPrintVarCost[] | null
}

/** `printpricelist/2.0` : prix de manutention par pièce d'un code (`A` … `E`, `Z`). */
export interface MidoceanPrintManipulation {
  code?: MidoceanText
  description?: MidoceanText
  price?: MidoceanText
}

export interface MidoceanPrintPriceFeed {
  currency?: MidoceanText
  pricelist_valid_from?: MidoceanText
  pricelist_valid_until?: MidoceanText
  print_manipulations?: MidoceanPrintManipulation[] | null
  print_techniques?: MidoceanPrintTechniquePrice[] | null
}

/** Flux annexes lus par le connecteur (`null` = flux indisponible). */
export interface MidoceanFeeds {
  locale: SupplierFeedLocale
  /** Jour de l'import (`AAAA-MM-JJ`) : écarte les réassorts déjà passés. */
  today: string
  prices: unknown
  stock: unknown
  printData: unknown
  printPrices: unknown
}

/** Prix net d'un SKU : paliers et fin de validité (`null` = inconnue ou sans échéance). */
export interface MidoceanPriceEntry {
  tiers: NormalizedPriceTier[]
  validUntil: string | null
}

/** Copie locale de chaque flux (`tmp/supplier_feeds/`), `null` si absente du cache. */
export type MidoceanCachedFeeds = Record<keyof MidoceanRawFeeds, unknown>

/** Chemin d'API de chaque flux Midocean, par nom (`MidoceanConnector.feedPaths`). */
export type MidoceanFeedPaths = Record<keyof MidoceanRawFeeds, string>

/** Flux Midocean lus par le connecteur, `products` compris (`null` = flux indisponible). */
export interface MidoceanRawFeeds extends Omit<MidoceanFeeds, 'locale' | 'today'> {
  products: unknown[]
}

/** Stock d'un SKU et son prochain réassort. */
export interface MidoceanStockEntry {
  quantity: number | null
  nextArrivalDate: string | null
  nextArrivalQty: number | null
}

/** Grille d'une tranche de surface (cm²) ; `areaTo` à 0 = tranche unique, sans borne. */
export interface MidoceanPrintPriceRange {
  areaFrom: number
  areaTo: number
  tiers: NormalizedPriceTier[]
}

/** Prix d'une technique : frais fixes et grilles par tranche de surface croissante. */
export interface MidoceanTechniquePricing {
  setupCharge: number | null
  ranges: MidoceanPrintPriceRange[]
}

/** Midocean : flux annexes indexés une fois par import. */
export interface MidoceanCatalogueIndex {
  /** Devise de `pricelist` (`EUR` par défaut). */
  currency: string
  /** Paliers et fin de validité par SKU. */
  prices: Map<string, MidoceanPriceEntry>
  /** Fin de validité de `printpricelist` (`null` = inconnue ou sans échéance). */
  markingPriceValidUntil: string | null
  stock: Map<string, MidoceanStockEntry>
  /** Lignes brutes de `stock/2.0` par SKU (archivées dans les extras). */
  stockRows: Map<string, MidoceanStockRow>
  /** Marquage par `master_code`. */
  printData: Map<string, MidoceanPrintProduct>
  /** Libellé d'une technique dans la langue du flux, par identifiant. */
  techniqueLabels: Map<string, string>
  techniquePrices: Map<string, MidoceanTechniquePricing>
  /** Prix de manutention par pièce, par code. */
  manipulationPrices: Map<string, number>
}

/** Contexte de traduction d'une position de marquage d'une fiche. */
export interface MidoceanMarkingContext {
  index: MidoceanCatalogueIndex
  /** Surface maximale de la position (cm²), `null` si inconnue. */
  areaCm2: number | null
  /** Prix de manutention par pièce de la fiche, 0 sans manutention. */
  manipulationPrice: number
}

/** Nature d'un document Midocean, par `subtype` de `digital_assets`. */
export interface MidoceanDocumentKind {
  type: ProductDocumentType
  /** Nom affichable ; `null` = à déduire du type. */
  name: string | null
  /** Certification attestée sans ambiguïté par ce document (« FSC », « EN71 »). */
  certification?: string
}

/**
 * Niveaux de nœuds des flux Midocean qu'archive `midoceanExtras` : fiche,
 * déclinaison, ligne de stock, marquage d'une fiche, position et technique.
 */
export type MidoceanExtrasLevel =
  'product' | 'variant' | 'stock' | 'printProduct' | 'position' | 'technique'

/** Clés de chaque niveau de nœud Midocean. */
export type MidoceanKeysByLevel = Record<MidoceanExtrasLevel, readonly string[]>
