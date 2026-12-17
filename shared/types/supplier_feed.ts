import type ReferenceMatcher from '#shared/helpers/reference_matcher'
import type SizeMatcher from '#shared/helpers/size_matcher'
import type { ProductDocumentType } from './document.js'
import type { DefaultOriginScope } from './organization.js'

/**
 * Connecteurs de flux fournisseurs (catalogues réels importés par API / flux).
 * Voir `docs/supplier-feeds.md`.
 */
export const SUPPLIER_FEED_KEYS = [
  'pfconcept',
  'passot',
  'inspirion',
  'makito',
  'midocean',
] as const

export type SupplierFeedKey = (typeof SUPPLIER_FEED_KEYS)[number]

/** Liste de connecteurs lue en ligne de commande : clés reconnues et valeurs inconnues. */
export interface SupplierFeedKeyList {
  keys: SupplierFeedKey[]
  unknown: string[]
}

/** Langues demandables aux fournisseurs (intersection de ce qu'ils exposent). */
export const SUPPLIER_FEED_LOCALES = ['fr', 'en', 'de', 'es'] as const

export type SupplierFeedLocale = (typeof SUPPLIER_FEED_LOCALES)[number]

/** Fiche fournisseur créée / mise à jour à l'import. */
export interface SupplierFeedIdentity {
  slug: string
  name: string
  country: string
  website: string
}

/** Cache disque d'un flux (`tmp/supplier_feeds/`), voir `SupplierHttpClient.getJson`. */
/** Téléchargement d'un fichier de flux (`SupplierHttpClient.getBuffer`). */
export interface FeedFileDownloadOptions {
  /** Plafond en octets : au-delà, `SupplierFeedFileTooLargeException` (sans tout lire si annoncé). */
  maxBytes?: number
  /** Timeout propre (défaut : celui des images). */
  timeoutMs?: number
}

export interface FeedCacheOptions {
  /** Ignore la copie locale et retélécharge le flux. */
  refresh: boolean
  /**
   * Identité du compte quand les en-têtes changent à chaque exécution (jeton de
   * session) : remplace les en-têtes dans la clé de cache.
   */
  scope?: string
}

export interface FetchCatalogueOptions {
  /** Nombre maximal de produits (modèles) renvoyés ; `null` = catalogue entier. */
  limit: number | null
  locale: SupplierFeedLocale
  /** Retélécharge les flux au lieu de réutiliser le cache disque (`--refresh`). */
  refresh?: boolean
  /**
   * Appelé pour chaque flux annexe (prix, stock, marquage…) indisponible : le
   * catalogue est renvoyé sans ces données, à l'appelant de décider s'il l'écrit.
   */
  onMissingFeed?: (feed: string) => void
  /**
   * Appelé pour chaque flux lu, avec son état global (dates, devise, volume,
   * données sans fiche) : `SupplierCatalogueImporter` l'écrit dans
   * `supplier_feed_snapshots`. Un connecteur sans ces données ne l'appelle pas.
   */
  onFeedSnapshot?: (snapshot: SupplierFeedSnapshotInput) => void
}

/**
 * État global d'un flux à un import (une ligne de `supplier_feed_snapshots`
 * par fournisseur et par flux). Dates en `AAAA-MM-JJ`, `null` si le flux ne
 * les donne pas. `payload` : données du flux qui ne s'attachent à aucune fiche
 * (grille de marquage complète, libellés des techniques…), conservées brutes.
 * Elles portent des prix nets : jamais transformées vers le front ni indexées.
 */
export interface SupplierFeedSnapshotInput {
  /** Identifiant stable du flux (chemin d'API : `printpricelist/2.0`). */
  feed: string
  sourceDate: string | null
  validFrom: string | null
  validUntil: string | null
  currency: string | null
  recordCount: number | null
  payload: Record<string, unknown> | null
}

/** Contexte d'une lecture de flux annexe : cache et signalement d'un flux manquant. */
export interface FeedRequestContext {
  cache: FeedCacheOptions
  onMissingFeed?: (feed: string) => void
}

export interface NormalizedPriceTier {
  minQuantity: number
  unitPrice: number
}

export interface NormalizedImage {
  url: string
  role: 'primary' | 'view' | 'lifestyle' | 'marked'
}

/**
 * Document PDF d'une fiche (certificat, déclaration de conformité, notice…).
 * Copié une fois par URL dans Cellar et rattaché à la fiche (lot 4b,
 * `SupplierDocumentService`).
 */
export interface NormalizedDocument {
  url: string
  type: ProductDocumentType
  /** Nom affichable (« Certificat FSC ») ; `null` = à déduire du type. */
  name: string | null
}

export interface NormalizedVariant {
  sku: string
  /**
   * Libellé couleur brut du fournisseur (rapproché des valeurs `color`),
   * persisté tel quel (`product_variants.color_label`).
   */
  colorLabel: string | null
  /**
   * Famille de couleur annoncée par le fournisseur (« Bleu » pour « French
   * Marine »). Jamais persistée : sert de repli au rapprochement du référentiel
   * quand `colorLabel` n'y est pas reconnu.
   */
  colorGroupLabel: string | null
  /** Code couleur du fournisseur (« WH »), `product_variants.color_code`. */
  colorCode: string | null
  /** Référence Pantone (« 286 C »), `product_variants.pantone`. */
  pantone: string | null
  /**
   * Taille brute (« XL », « M/L », « 5-6 »), rapprochée de l'attribut `size`
   * du référentiel (`SizeMatcher`) : facette de la fiche et axe de la
   * déclinaison. Le libellé brut n'est pas stocké.
   */
  sizeLabel: string | null
  gtin: string | null
  stockQuantity: number | null
  /** Date du prochain réassort (`AAAA-MM-JJ`), `product_variants.next_arrival_date`. */
  nextArrivalDate: string | null
  /** Quantité attendue au prochain réassort, `product_variants.next_arrival_qty`. */
  nextArrivalQty: number | null
  /** Paliers propres à la variante (vide = prix du produit). */
  priceTiers: NormalizedPriceTier[]
  /**
   * Fin de validité du prix net (`AAAA-MM-JJ`), `product_variants.price_valid_until`.
   * `null` = inconnue ou sans échéance (`9999-12-31` ramené à `null`).
   */
  priceValidUntil: string | null
  images: NormalizedImage[]
}

export interface NormalizedMarkingTechnique {
  /** Libellé brut du fournisseur (rapproché de `marking_techniques.synonyms`). */
  label: string
  maxColors: number | null
  setupCharge: number | null
  /** Technique proposée par défaut sur la position (`is_default`). */
  isDefault: boolean
  priceTiers: NormalizedPriceTier[]
}

export interface NormalizedMarkingPosition {
  name: string
  maxWidthMm: number | null
  maxHeightMm: number | null
  /**
   * Photos de la position (avec la zone de marquage dessinée, puis sans) et
   * gabarit PDF. Lot 4c : une seule photo copiée dans Cellar (la zone dessinée
   * d'abord), le gabarit devient un document `marking_template` de la fiche.
   */
  imageWithAreaUrl: string | null
  imageWithoutAreaUrl: string | null
  templateUrl: string | null
  techniques: NormalizedMarkingTechnique[]
}

export interface NormalizedPackaging {
  packageType: string | null
  unitGrossWeightG: number | null
  /** Pièces par carton intérieur (`product_packagings.inner_carton_qty`). */
  innerCartonQty: number | null
  outerCartonQty: number | null
  outerCartonLengthMm: number | null
  outerCartonWidthMm: number | null
  outerCartonHeightMm: number | null
  outerCartonGrossWeightG: number | null
  /** Volume du carton maître en m³ (`product_packagings.outer_carton_volume_m3`). */
  outerCartonVolumeM3: number | null
}

/**
 * Produit normalisé, indépendant du fournisseur, prêt à être persisté. Le
 * modèle est calé sur le flux le plus complet (Midocean) : un connecteur qui
 * ne dispose pas d'une donnée la laisse à `null` (ou tableau vide).
 */
export interface NormalizedProduct {
  /** Identifiant stable chez le fournisseur (code modèle / SKU parent). */
  externalId: string
  name: string
  description: string | null
  keywords: string[]
  brand: string | null
  hsCode: string | null
  /** Code ISO alpha-2 si reconnu, sinon `null`. */
  originCountry: string | null
  /** Catégorie brute du fournisseur, conservée pour traçabilité. */
  categoryRaw: string | null
  /** Libellés matière bruts (rapprochés des valeurs `material`). */
  materialLabels: string[]
  lifecycleStatus: 'active' | 'new' | 'end_of_series'
  /**
   * Date de sortie réelle (`AAAA-MM-JJ`). `null` = inconnue : l'import garde
   * alors la date existante (date d'import d'une nouveauté à la création).
   */
  releasedAt: string | null
  /** Dimensions du produit (mm) et leur texte brut (« 38X42CM »). */
  lengthMm: number | null
  widthMm: number | null
  heightMm: number | null
  diameterMm: number | null
  dimensionsRaw: string | null
  /** Poids net d'une pièce (g). */
  netWeightG: number | null
  /** Contenance (ml). */
  capacityMl: number | null
  /** Genre brut du fournisseur (« Hommes », « Unisexe »). */
  gender: string | null
  /**
   * Libellés bruts de certification (« FSC », « OEKO-TEX »), rapprochés du
   * référentiel des labels et rattachés à la fiche en `feed` (lot 4a).
   */
  certificationLabels: string[]
  /** PDF copiés dans Cellar et rattachés à la fiche (lot 4b), voir `NormalizedDocument`. */
  documents: NormalizedDocument[]
  leadTimeDays: number | null
  videoUrl: string | null
  currency: string
  priceTiers: NormalizedPriceTier[]
  variants: NormalizedVariant[]
  images: NormalizedImage[]
  markingPositions: NormalizedMarkingPosition[]
  /**
   * Fin de validité de la grille de marquage du fournisseur (`AAAA-MM-JJ`),
   * `products.marking_price_valid_until` ; `null` = inconnue ou sans échéance.
   */
  markingPriceValidUntil: string | null
  packaging: NormalizedPackaging | null
  /**
   * Champs du flux sans colonne, archivés tels quels dans `product_feed_extras`.
   * Absent = le connecteur n'archive rien : la table n'est pas touchée.
   */
  feedExtras?: ProductFeedExtras
}

/** Caractéristiques physiques d'une fiche, colonnes de même nom sur `products`. */
export type NormalizedProductSpecs = Pick<
  NormalizedProduct,
  | 'lengthMm'
  | 'widthMm'
  | 'heightMm'
  | 'diameterMm'
  | 'dimensionsRaw'
  | 'netWeightG'
  | 'capacityMl'
  | 'gender'
>

/** Champs de `NormalizedProduct` ajoutés pour Midocean, absents des flux plus pauvres. */
export type NormalizedProductExtras = NormalizedProductSpecs &
  Pick<
    NormalizedProduct,
    'releasedAt' | 'certificationLabels' | 'documents' | 'markingPriceValidUntil'
  >

/** Champs de `NormalizedVariant` ajoutés pour Midocean. */
export type NormalizedVariantExtras = Pick<
  NormalizedVariant,
  | 'colorGroupLabel'
  | 'colorCode'
  | 'pantone'
  | 'sizeLabel'
  | 'nextArrivalDate'
  | 'nextArrivalQty'
  | 'priceValidUntil'
>

/** Champs de `product_variants` alimentés par les flux fournisseurs (`variantFeedFields`). */
export type VariantFeedField =
  'colorLabel' | 'colorCode' | 'pantone' | 'nextArrivalDate' | 'nextArrivalQty' | 'priceValidUntil'

/** Champs de `NormalizedPackaging` ajoutés pour Midocean. */
export type NormalizedPackagingExtras = Pick<
  NormalizedPackaging,
  'innerCartonQty' | 'outerCartonVolumeM3'
>

/** Champs de `NormalizedMarkingPosition` ajoutés pour Midocean. */
export type NormalizedMarkingPositionExtras = Pick<
  NormalizedMarkingPosition,
  'imageWithAreaUrl' | 'imageWithoutAreaUrl' | 'templateUrl'
>

/** Colonnes de `product_packagings` écrites par l'import (décimal en chaîne). */
export interface SupplierPackagingColumns {
  packageType: string | null
  unitGrossWeightG: number | null
  innerCartonQty: number | null
  outerCartonQty: number | null
  outerCartonLengthMm: number | null
  outerCartonWidthMm: number | null
  outerCartonHeightMm: number | null
  outerCartonGrossWeightG: number | null
  outerCartonVolumeM3: string | null
}

/** Bilan d'un import, affiché par la commande. */
export interface SupplierImportSummary {
  supplier: SupplierFeedKey
  fetched: number
  created: number
  updated: number
  failed: number
  /**
   * Fiches du fournisseur absentes d'un flux **complet** (`--full`, ou moins de
   * `--limit` produits récupérés), désactivées. Toujours 0 sur un flux tronqué.
   */
  deactivated: number
  /**
   * Fiches absentes du flux **non** désactivées parce qu'elles dépassent le
   * garde-fou de désactivation en masse (flux probablement amputé).
   */
  deactivationSkipped: number
  unmatchedCategories: string[]
  unmatchedTechniques: string[]
  /** Tailles brutes sans aucune valeur reconnue (pointures, « MUJ »…), triées. */
  unmatchedSizes: string[]
  /** Libellés de certification sans label du référentiel, triés. */
  unmatchedCertifications: string[]
  /**
   * Flux annexes indisponibles (prix, stock, marquage…). Non vide sur un import
   * intégral = import annulé avant toute écriture.
   */
  missingFeeds: string[]
  /**
   * Déclinaisons dont le prix net est déjà expiré (`priceValidUntil` passée) :
   * importées quand même, journalisées en `warn`.
   */
  expiredPrices: number
  errors: { externalId: string; message: string }[]
}

/** Nature d'une valeur relevée dans un flux (`node ace supplier:feed-keys`). */
export type FeedValueKind = 'string' | 'number' | 'boolean' | 'null' | 'array' | 'object'

/**
 * Clé relevée dans un flux : chemin (`[].variants[].sku`, `[]` = élément de
 * liste), nombre de nœuds qui la portent et natures de ses valeurs.
 */
export interface FeedKeyStat {
  path: string
  count: number
  kinds: FeedValueKind[]
}

/**
 * Ensemble exhaustif des clés d'une interface de flux (`{ sku: true, … }`) :
 * le compilateur refuse un champ oublié ou inventé.
 */
export type FeedFieldSet<T> = Record<keyof Required<T>, true>

/** Valeur distincte d'un champ **non tarifaire** et sa fréquence. */
export interface FeedValueStat {
  value: string
  count: number
}

/**
 * Clés connues d'un nœud de flux (celles que nos types décrivent) et de ses
 * listes enfants, par nom de champ (`variants` → schéma d'une déclinaison).
 * Un champ sans schéma enfant est opaque : ce qu'il contient n'est pas vérifié.
 */
export interface FeedKeySchema {
  fields: readonly string[]
  children?: Record<string, FeedKeySchema>
}

/** Nœud JSON quelconque d'un flux fournisseur (parcouru par `feed_tree`). */
export type FeedNode = Record<string, unknown>

/**
 * Champs bruts d'un flux qui n'ont pas de colonne (`product_feed_extras`),
 * valeurs vides retirées. Jamais de prix ; jamais exposés au front ni indexés.
 */
export interface ProductFeedExtras {
  /** Champs de la fiche (et sous-clés par flux annexe : `printdata`…). */
  product: FeedNode
  /** Champs de chaque déclinaison, par SKU (et sous-clé `stock`). */
  variants: Record<string, FeedNode>
  /** Champs de chaque position de marquage, par identifiant de position. */
  positions: Record<string, FeedNode>
}

/** Écriture des extras d'une fiche (`ProductFeedExtrasService.sync`). */
export interface ProductFeedExtrasWrite {
  productId: number
  supplierId: number
  extras: ProductFeedExtras
}

/** PF Concept : ligne de marquage (`printFeedRow`) d'un article. */
export interface PfConceptPrintRow {
  location: string
  method: string
  printCode: string
  maxColors: number | null
  widthMm: number | null
  heightMm: number | null
}

/** PF Concept : prix d'appel d'un code d'impression (`decoCharge`). */
export interface PfConceptPrintPrice {
  setupCharge: number | null
  tiers: NormalizedPriceTier[]
}

/** Prix nets d'un article et leur devise (PF Concept, Inspirion). */
export interface PfConceptItemPrices {
  currency: string
  tiers: NormalizedPriceTier[]
}

/** Passot : produit parent et ses déclinaisons (regroupées par `main_sku`). */
export interface PassotProductGroup {
  parentSku: string
  parent: FeedNode | null
  children: FeedNode[]
}

/** Inspirion : flux annexes indexés par `article_id` (déclinaison), sauf mention contraire. */
export interface InspirionCatalogueIndex {
  prices: Map<string, PfConceptItemPrices>
  /** Stock disponible pour la France (`stock_france`). */
  stock: Map<string, number>
  /** Rubriques traduites (« parent > rubrique »). */
  categories: Map<string, string[]>
  /** Nœud `printdata` de l'article (positions, méthodes, codes d'impression). */
  printData: Map<string, FeedNode>
  /** Prix d'un code d'impression (`printcode`). */
  printPrices: Map<string, { setupCharge: number | null; tiers: NormalizedPriceTier[] }>
  /** Délai d'expédition en jours ouvrés (avec marquage si connu). */
  deliveryTimes: Map<string, number>
}

/** Inspirion : méthode d'impression d'une position — sa technique et les surfaces de ses codes. */
export interface InspirionPrintMethod {
  technique: NormalizedMarkingTechnique
  /** Nœuds `print_area` de tous les codes d'impression de la méthode. */
  areas: FeedNode[]
}

/** Makito : page de `/products` et pagination annoncée (`page_info`). */
export interface MakitoProductsPage {
  products: FeedNode[]
  lastPage: number | null
  total: number | null
}

/** Makito : technique d'une zone de marquage (`/markings`), jointe par `technique_ref`. */
export interface MakitoMarkingRow {
  areaId: string
  techniqueRef: string
  maxColors: number | null
  widthMm: number | null
  heightMm: number | null
}

/**
 * Makito : flux annexes indexés une fois par import. Clé = `ref` produit, sauf
 * mention contraire.
 */
export interface MakitoCatalogueIndex {
  /** `/descriptionslang` : type d'article (« Foulard »), composition, infos. */
  sheets: Map<string, FeedNode>
  /** `/descriptionextlang` : description rédigée. */
  descriptions: Map<string, string>
  keywords: Map<string, string[]>
  categories: Map<string, string[]>
  variants: Map<string, FeedNode[]>
  /** Libellé couleur par `color_code`. */
  colors: Map<string, string>
  /** Stock disponible immédiatement, par `matnr`. */
  stock: Map<string, number>
  prices: Map<string, NormalizedPriceTier[]>
  images: Map<string, NormalizedImage[]>
  markings: Map<string, MakitoMarkingRow[]>
  /** Libellé de zone par `print_area_id`. */
  areaLabels: Map<string, string>
  /** Technique (`ref` produit + `technique_ref`) : libellé traduit. */
  techniqueLabels: Map<string, string>
  /** Prix d'une technique par `technique_ref`. */
  techniquePrices: Map<string, { setupCharge: number | null; tiers: NormalizedPriceTier[] }>
  /** Délai de marquage export le plus court (jours) par `technique_ref`. */
  leadTimes: Map<string, number>
}

/**
 * Entrée d'un référentiel rapprochable (catégorie, valeur d'attribut,
 * technique) : ses libellés connus (slug, nom traduit, synonymes). À longueur
 * de correspondance égale, la plus forte `priority` l'emporte (ex. catégorie
 * feuille plutôt que racine).
 */
export interface ReferenceEntry {
  id: number
  labels: string[]
  priority: number
}

/** Attribut « Tailles disponibles » du référentiel, commun à tout le catalogue. */
export const SIZE_ATTRIBUTE_SLUG = 'size'

/** Valeur « Tailles enfant » : reçoit les tailles exprimées en âge (« 5-6 », « 8 »). */
export const KIDS_SIZE_SLUG = 'kids'

/** Valeur de taille du référentiel et ses libellés connus (synonymes, traductions). */
export interface SizeReferenceEntry {
  id: number
  slug: string
  labels: string[]
}

/**
 * Valeurs d'attribut d'une déclinaison importée : celles de la déclinaison
 * (une par attribut) et celles qu'elle apporte aux facettes de la fiche.
 */
export interface VariantAttributeValueIds {
  variant: number[]
  facets: number[]
}

/** Résultat de l'écriture d'une fiche importée (transaction de `SupplierCatalogueImporter`). */
export interface SupplierProductWrite {
  productId: number
  created: boolean
  /** Fiche publiée : une fiche désactivée n'est ni traduite ni republiée. */
  isActive: boolean
  /** Texte source nouveau ou modifié, ou fiche jamais traduite : à mettre en file de traduction. */
  needsTranslation: boolean
  /** Objets de stockage libérés, à supprimer après la transaction. */
  tombstones: Array<number | null>
  /** Images dont les variantes (miniatures) sont à générer après la transaction. */
  variantImageIds: number[]
}

/**
 * Fichiers d'une fiche copiés dans Cellar avant la transaction d'écriture.
 * `null` = laissés tels quels (`--skip-images` / `--skip-documents`, galerie en
 * échec de téléchargement).
 */
export interface SupplierProductDownloads {
  images: ResolvedSupplierImage[] | null
  /** Photos des zones de marquage ; `null` avec `--skip-images`. */
  markingImages: ResolvedMarkingImages | null
  documents: ResolvedFeedDocuments | null
}

/**
 * Photos des zones de marquage copiées dans Cellar (lot 4c) : objet Cellar par
 * URL du flux. Une URL absente n'a pas pu être copiée cette fois (photo connue
 * gardée). `freshStorageObjectIds` : copies neuves, à libérer si l'écriture échoue.
 */
export interface ResolvedMarkingImages {
  byUrl: Map<string, number>
  freshStorageObjectIds: number[]
}

/**
 * Médias des zones de marquage pour l'écriture d'une fiche : gabarits rattachés
 * (id du document `marking_template` par URL) et photos copiées (`null` = photos
 * laissées telles quelles).
 */
export interface SupplierMarkingMedia {
  templateIds: Map<string, number>
  images: ResolvedMarkingImages | null
}

/** Ce qu'il faut pour réécrire le marquage d'une fiche importée. */
export interface SupplierMarkingSync {
  normalized: NormalizedProduct
  refs: SupplierReferences
  images: ResolvedMarkingImages | null
}

/** Image de flux téléchargée et acceptée, prête à stocker. */
export interface FeedImageFile {
  content: Buffer
  extension: string
  mimeType: string
}

/** Octets attendus à une position du fichier. */
export interface FeedImageSignaturePart {
  offset: number
  bytes: number[]
}

/** Signature binaire d'un format d'image de flux accepté. */
export interface FeedImageSignature {
  mimeType: string
  parts: FeedImageSignaturePart[]
}

/** Type d'une image de flux acceptée : type MIME normalisé et extension. */
export interface FeedImageType {
  mimeType: string
  extension: string
}

/** Extension de fichier par type MIME des images de flux acceptées. */
export const FEED_IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
}

/** Résultat de la synchronisation d'une galerie importée. */
export interface SupplierImageSync {
  tombstones: Array<number | null>
  variantImageIds: number[]
}

/** Options d'import passées par la commande `supplier:import`. */
export interface SupplierImportOptions {
  /** `null` = catalogue entier (`--full`). */
  limit: number | null
  locale: SupplierFeedLocale
  /** Retélécharge les flux au lieu de réutiliser le cache disque. */
  refresh?: boolean
  /** Désactive les fiches absentes même au-delà du garde-fou de masse. */
  allowMassDeactivation?: boolean
  dryRun: boolean
  /** Ne touche pas à la galerie (sinon les images sont copiées dans Cellar). */
  skipImages: boolean
  /** Ne touche pas aux documents PDF du flux (sinon copiés dans Cellar, lot 4b). */
  skipDocuments?: boolean
}

/**
 * Référentiels chargés une fois par import pour rapprocher les libellés bruts.
 * `values` donne, pour une valeur d'attribut, son attribut et sa famille
 * (nuance → couleur parente).
 */
export interface SupplierReferences {
  categories: ReferenceMatcher
  colors: ReferenceMatcher
  materials: ReferenceMatcher
  sizes: SizeMatcher
  techniques: ReferenceMatcher
  /** Labels de conformité (slug, synonymes, noms traduits). */
  certifications: ReferenceMatcher
  fallbackCategoryId: number
  values: Map<number, { attributeId: number; parentValueId: number | null; slug: string }>
  /**
   * Provenance par défaut du fournisseur importé (repli de la zone d'une fiche
   * sans origine). Posée par l'import une fois la fiche fournisseur connue.
   */
  defaultOriginScope?: DefaultOriginScope | null
}

/** Image retenue pour la galerie, éventuellement déjà copiée dans Cellar. */
/**
 * Document de flux prêt à être rattaché : sa copie Cellar, réutilisée (même URL
 * déjà copiée) ou fraîchement téléchargée.
 */
export interface ResolvedFeedDocument {
  /** URL d'origine chez le fournisseur (`product_documents.source_url`). */
  sourceUrl: string
  type: ProductDocumentType
  originalName: string
  storageObjectId: number
  sizeBytes: number
}

/**
 * Documents d'une fiche à rattacher (`SupplierDocumentService.resolve`) :
 * `announcedUrls` = toutes les URL du flux, copiées ou non (une URL annoncée
 * mais en échec n'est pas retirée) ; `freshStorageObjectIds` = copies faites
 * pour cet import, à libérer si l'écriture échoue.
 */
export interface ResolvedFeedDocuments {
  announcedUrls: string[]
  documents: ResolvedFeedDocument[]
  freshStorageObjectIds: number[]
}

/** Copie Cellar d'un PDF de flux (réutilisée ou fraîche). */
export interface FeedDocumentCopy {
  storageObjectId: number
  sizeBytes: number
}

/** Ligne `product_documents` écrite par l'import (`source_url` renseignée). */
export interface FeedDocumentRow {
  id: number
  sourceUrl: string
  type: ProductDocumentType
  originalName: string
  storageObjectId: number | null
}

/** Écritures à faire sur les documents de flux d'une fiche (`feedDocumentChanges`). */
export interface FeedDocumentChanges {
  insert: ResolvedFeedDocument[]
  update: Array<Pick<FeedDocumentRow, 'id' | 'type' | 'originalName'>>
  /** Lignes dont l'URL a disparu du flux : supprimées, leur fichier libéré. */
  remove: FeedDocumentRow[]
}

export interface ResolvedSupplierImage {
  /** URL d'affichage : la copie Cellar. */
  url: string
  /** URL d'origine chez le fournisseur (`product_images.source_url`). */
  sourceUrl: string
  role: NormalizedImage['role']
  storageObjectId: number
}
