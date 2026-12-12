import type { ContentLocale, Locale } from './i18n.js'
import type { ProductQualityIssue, ProductQualityReport } from './product_quality.js'
import type { CategoryType } from './category.js'
import type { AttributeWithValuesType } from './attribute.js'
import type { ImageVariantType } from './image_variant.js'
import type { ProductDocumentFile } from './document.js'
import type { CertificationType } from './certification.js'
import type {
  ProductMarkingPositionType,
  ProductMarkingPositionInput,
  ProductMarkingPriceTierType,
  ProductMarkingPriceTierInput,
} from './marking.js'

/**
 * Statut « cycle de vie » d'un produit (écart 5). Distinct de `isActive`, qui
 * reste le simple interrupteur de publication : un produit peut être `active` et
 * dépublié, ou `new` et publié.
 */
/** Produits par page dans le catalogue public et ses résultats de recherche (multiple de 2, 3 et 4 colonnes). */
export const CATALOGUE_PER_PAGE = 48

export const PRODUCT_LIFECYCLE_STATUSES = ['active', 'new', 'end_of_series', 'retired'] as const

export type ProductLifecycleStatus = (typeof PRODUCT_LIFECYCLE_STATUSES)[number]

export const DEFAULT_PRODUCT_LIFECYCLE_STATUS: ProductLifecycleStatus = 'active'

/**
 * Zone de provenance **dérivée** servant le filtre à 3 états (écart 9). Jamais
 * saisie : calculée à partir de `originCountry`/`madeInEurope` par
 * `ProductOriginService`. `null` (hors de cet enum) = origine inconnue, exclue
 * des cases France/Europe.
 */
export const ORIGIN_ZONES = ['france', 'europe', 'other'] as const

export type OriginZone = (typeof ORIGIN_ZONES)[number]

/**
 * Statut de stock d'une **variante** (plan L98) : disponible, épuisé, sur
 * commande. `null` (hors de cet enum) = information de stock inconnue. Valeur
 * **neutre** (slug) : son libellé d'affichage est rendu côté UI via
 * `t('products.…stock.<slug>')`, pas stocké en base (comme les autres enums).
 *
 * La facette de recherche `stockStatus` est portée au **niveau produit**,
 * **agrégée** depuis les variantes actives par `ProductStockService` avec la
 * sémantique « priorité au disponible » (cf. `ProductStockService.deriveStatus`).
 */
export const PRODUCT_STOCK_STATUSES = ['in_stock', 'out_of_stock', 'on_order'] as const

export type ProductStockStatus = (typeof PRODUCT_STOCK_STATUSES)[number]

/**
 * Rôle d'une image de la galerie (écart 8) : principale, vue produit, mise en
 * situation, visuel marqué.
 */
export const PRODUCT_IMAGE_ROLES = ['primary', 'view', 'lifestyle', 'marked'] as const

export type ProductImageRole = (typeof PRODUCT_IMAGE_ROLES)[number]

/**
 * Fenêtre « Nouveautés » : un produit est neuf tant que `releasedAt` est à moins
 * de N jours. Sert à construire le seuil `releasedAfter` du filtre (écart 5).
 */
export const NEW_PRODUCT_WINDOW_DAYS = 90

/**
 * Tranche numérique fermée (plan L125). Sémantique `[minValue, maxValue[` : borne
 * basse **incluse**, borne haute **exclue** (pas de double comptage aux limites) ;
 * une borne `null` est **ouverte** (`< maxValue` ou `≥ minValue`). Identique à la
 * sémantique des tranches d'attributs de catégorie (`CategoryAttributeRangeType`).
 * Le libellé n'est jamais stocké : il se rend côté UI depuis les bornes + unité /
 * devise + locale (`rangeBetween`/`rangeUnder`/`rangeOver`).
 */
export interface NumericBucket {
  minValue: number | null
  maxValue: number | null
}

/**
 * Tranches de **prix** (facette transverse à buckets, plan L125) sur le palier le
 * plus bas (`products.price_min`). Bornes **partagées** codées ici — pas en base,
 * pas via `category_attribute_ranges` qui ne concerne que les attributs de
 * catégorie. En **EUR**, devise d'affichage par défaut : pas de conversion
 * multi-devises, le filtre porte sur `price_min` brut (limite documentée dans
 * `docs/search.md`).
 */
export const PRICE_BUCKETS: NumericBucket[] = [
  { minValue: null, maxValue: 1 },
  { minValue: 1, maxValue: 2 },
  { minValue: 2, maxValue: 5 },
  { minValue: 5, maxValue: 10 },
  { minValue: 10, maxValue: 25 },
  { minValue: 25, maxValue: null },
]

/**
 * Tranches de **quantité minimum de commande** (facette transverse à buckets,
 * plan L125) sur `products.min_quantity`. Bornes **partagées** codées ici.
 */
export const MOQ_BUCKETS: NumericBucket[] = [
  { minValue: null, maxValue: 50 },
  { minValue: 50, maxValue: 100 },
  { minValue: 100, maxValue: 250 },
  { minValue: 250, maxValue: 500 },
  { minValue: 500, maxValue: 1000 },
  { minValue: 1000, maxValue: null },
]

/**
 * Sélection d'une tranche d'attribut numérique EAV (plan L125) : le slug de
 * l'attribut + les bornes `[minValue, maxValue[` cochées (une borne `null` est
 * ouverte). C'est le couple **slug + bornes** qui identifie la tranche (jamais un
 * index : contrairement aux buckets prix/MOQ, les tranches EAV sont propres à la
 * catégorie, pas une liste fermée partagée). Déclaré en `type` (contrainte props
 * Inertia).
 */
export type AttributeRangeSelectionType = {
  slug: string
  minValue: number | null
  maxValue: number | null
}

/**
 * Tranche numérique d'une facette à buckets (prix/MOQ) prête pour l'UI : son
 * `index` dans la liste fermée partagée (`PRICE_BUCKETS`/`MOQ_BUCKETS`) — c'est lui
 * que l'UI renvoie pour cocher/décocher —, ses bornes (pour le libellé) et son
 * **compteur** (somme de la distribution de facette sur la tranche). `count` vaut
 * `null` quand le moteur est indisponible (l'UI affiche la tranche sans badge).
 * Déclaré en `type` (contrainte props Inertia).
 */
export type NumericFacetBucketType = {
  index: number
  minValue: number | null
  maxValue: number | null
  count: number | null
}

/**
 * Facette à buckets (prix ou MOQ) : les tranches de la liste fermée partagée
 * enrichies de compteurs. `hasCounts` est `false` quand le moteur de recherche
 * est indisponible (compteurs `null`). Déclaré en `type` (contrainte props Inertia).
 */
export type NumericFacetBarType = {
  buckets: NumericFacetBucketType[]
  hasCounts: boolean
}

/**
 * Facettes numériques **transverses** du catalogue (plan L125) : prix (palier le
 * plus bas) et MOQ. Transverses aux catégories (comme certifications / stock),
 * donc disponibles **sans catégorie sélectionnée**. Déclaré en `type` (contrainte
 * props Inertia).
 */
export type CatalogueNumericFacetsType = {
  price: NumericFacetBarType
  moq: NumericFacetBarType
}

/**
 * Compteurs d'une facette d'énumération fermée (provenance, stock), indexés par
 * valeur de l'enum. `hasCounts` est `false` quand le moteur de recherche est
 * indisponible (l'UI affiche alors toutes les options). Déclaré en `type`
 * (contrainte props Inertia).
 */
export type EnumFacetCountsType = {
  counts: Record<string, number>
  hasCounts: boolean
}

/** Facettes d'énumération transverses du catalogue : provenance et stock. */
export type CatalogueEnumFacetsType = {
  origin: EnumFacetCountsType
  stock: EnumFacetCountsType
}

/**
 * Traduction d'un produit (une ligne par locale). `keywords` et
 * `marketingPoints` sont des listes par locale (écart 5).
 */
export interface ProductTranslationType {
  locale: Locale
  name: string
  description: string | null
  keywords: string[] | null
  marketingPoints: string[] | null
}

/**
 * Produit sérialisé pour le frontend : `name`/`description` sont déjà
 * résolus dans la locale active par le transformer.
 */
export type ProductType = {
  id: number
  supplierId: number
  categoryId: number
  name: string | null
  slug: string
  /**
   * Référence interne `<PRÉFIXE>-<NUMÉRO>`. La référence du fournisseur n'est
   * jamais exposée aux acheteurs (voir `SupplierProductListItemType`).
   */
  reference: string
  description: string | null
  // Colonnes decimal serialisees en chaine par Lucid.
  priceMin: string | null
  priceMax: string | null
  currency: string
  minQuantity: number | null
  /** Image principale d'origine (pleine taille). */
  imageUrl: string | null
  /**
   * Image des cartes et vignettes (#334) : variante `card` (400 px) de l'image
   * principale, repli sur l'original tant qu'elle n'est pas générée.
   */
  cardImageUrl: string | null
  originCountry: string | null
  madeInEurope: boolean
  isActive: boolean
  // Identité / classification (écart 5).
  brand: string | null
  hsCode: string | null
  isConfigurable: boolean
  lifecycleStatus: ProductLifecycleStatus
  releasedAt: string | null
  /**
   * Fin de validité des prix nets (`AAAA-MM-JJ`) : la plus proche de celles des
   * déclinaisons actives ; `null` = inconnue ou sans échéance.
   */
  priceValidUntil: string | null
  supplierCategoryRaw: string | null
  // Commercial (écart 7).
  leadTimeDays: number | null
  rushService: boolean
  rushLeadTimeDays: number | null
  // Médias (écart 8).
  videoUrl: string | null
  // Provenance dérivée (écart 9) — jamais saisie.
  originZone: OriginZone | null
  // Conformité (écart 4) : part de recyclé et mise en garde saisies ;
  // `isEco` est dérivé par la plateforme (jamais saisi).
  recycledContentPercent: number | null
  cautionComment: string | null
  isEco: boolean
  // Marquage structuré (écart 2) : le produit accepte-t-il un marquage ?
  printable: boolean
  createdAt: string
  updatedAt: string | null
}

/**
 * Ligne de la liste « Mes produits » du fournisseur : le produit, ses manques
 * et sa propre référence, réservée au fournisseur et à l'équipe plateforme.
 */
export type SupplierProductListItemType = ProductType & {
  qualityIssues: ProductQualityIssue[]
  supplierReference: string
}

/**
 * Facette portee par un produit (ligne du pivot product_attributes).
 * `attributeValueId` : valeur enumeree (couleur=bleu) ; `valueNumber` :
 * mesure libre (grammage) sans valeur enumeree.
 */
export interface ProductAttributeValueType {
  attributeId: number
  attributeValueId: number | null
  valueNumber: string | null
  valueString: string | null
}

/**
 * Filtres du catalogue public. `attributeValueIds` combine les facettes en
 * ET fiable (un produit doit porter *toutes* les valeurs sélectionnées).
 */
export type ProductDirectoryFilters = {
  search: string | null
  categoryId: number | null
  madeInEurope: boolean
  attributeValueIds: number[]
  // Labels de conformité (écart 4, ÉTAPE 6) : facette transverse aux catégories,
  // combinée en ET fiable (le produit doit porter *tous* les labels cochés).
  // Vide = pas de filtre certifications.
  certificationIds: number[]
  // Techniques de marquage : facette transverse, combinée en ET fiable (le
  // produit doit proposer *toutes* les techniques cochées). Vide = pas de filtre.
  markingTechniqueIds: number[]
  // Fournisseurs : facette transverse. Un produit n'a qu'un fournisseur, donc les
  // fournisseurs cochés se combinent en OU. Vide = pas de filtre fournisseur.
  supplierIds: number[]
  // Provenance à 3 états (écart 9) : les zones cochées se combinent en OU
  // (France OU Europe). Vide = pas de filtre de provenance.
  originZones: OriginZone[]
  // Statut de stock (plan L98) : facette transverse aux catégories, agrégée au
  // niveau produit. Les statuts cochés se combinent en OU (disponible OU sur
  // commande). Vide = pas de filtre de stock.
  stockStatuses: ProductStockStatus[]
  // Tranches de prix (plan L125) : facette transverse à buckets. Indices dans
  // `PRICE_BUCKETS` (liste fermée partagée) ; plusieurs tranches cochées se
  // combinent en OU. Vide = pas de filtre prix.
  priceBuckets: number[]
  // Tranches de MOQ (plan L125) : idem, indices dans `MOQ_BUCKETS`.
  moqBuckets: number[]
  // Tranches d'attributs numériques EAV (plan L125) : dépendantes de la catégorie
  // (slug + bornes). Plusieurs tranches d'un même attribut se combinent en OU, des
  // attributs différents en ET. Vide = pas de filtre de tranche EAV.
  attributeRanges: AttributeRangeSelectionType[]
  // Filtre « Nouveautés » (écart 5) : produits sortis dans la fenêtre récente.
  newOnly: boolean
  // Filtre dérivé « Éco-responsable » (écart 4) : ne garde que les produits
  // `is_eco`. `false` = pas de filtre éco.
  ecoOnly: boolean
  // Plafonds libres (lot 2 de la recherche) : « moins de 2 € », « à partir de 50
  // pièces », « livré sous 10 jours ». Bornes **incluses**, `null` = pas de plafond.
  // Posés par l'interprétation de la requête ou par l'URL ; indépendants des
  // tranches à buckets (`priceBuckets`, `moqBuckets`), avec lesquelles ils se
  // combinent en ET.
  priceMax: number | null
  moqMax: number | null
  leadTimeMax: number | null
  // Recherche par image (lot 3) : jeton de la session (`image=<uuid>` dans l'URL)
  // qui porte le vecteur de la photo envoyée. Ce n'est pas un filtre : il désigne
  // ce qu'on cherche, comme `search`. `null` = pas de photo.
  imageSearchId: string | null
  /**
   * Phrase d'origine d'une demande vague élargie à des noms de produits (lot 3 de
   * la recherche) : ce n'est pas un filtre, seulement de quoi l'afficher et y revenir.
   */
  expandedFrom: string | null
}

/**
 * Plus grand plafond accepté : au-delà, la valeur n'a pas de sens métier et
 * déborderait les colonnes entières de PostgreSQL (`min_quantity`,
 * `lead_time_days`). Une valeur supérieure est ignorée.
 */
export const CATALOGUE_CEILING_MAX = 1_000_000_000

/** Plafonds libres du catalogue : prix du premier palier, MOQ, délai de production (jours). */
export const CATALOGUE_CEILING_FILTERS = ['priceMax', 'moqMax', 'leadTimeMax'] as const

export type CatalogueCeilingFilter = (typeof CATALOGUE_CEILING_FILTERS)[number]

/** Les plafonds libres d'une recherche, tels que les portent filtres d'URL et filtre du moteur. */
export type CatalogueCeilings = Record<CatalogueCeilingFilter, number | null>

/**
 * Facettes exposées à la barre de filtres : catégories disponibles + attributs
 * filtrables avec leurs valeurs (déjà localisés).
 */
export type ProductCatalogueFacets = {
  categories: CategoryType[]
  attributes: AttributeWithValuesType[]
}

/**
 * Facette résolue d'un produit pour la fiche détaillée (nom d'attribut +
 * libellé de valeur, dans la locale active).
 */
export type ProductDetailAttributeType = {
  attributeSlug: string
  attributeName: string | null
  label: string | null
}

/**
 * Image de la galerie produit (sérialisée pour le frontend). Déclaré en
 * `type` — contrainte props Inertia `Record<string, JSONDataTypes>`.
 */
export type ProductImageType = {
  id: number
  url: string
  position: number
  width: number | null
  height: number | null
  // Rôle de l'image dans la galerie (écart 8) ; `null` = non typé.
  role: ProductImageRole | null
  // Variantes redimensionnées disponibles (vide tant que le job n'a pas tourné).
  variants: ImageVariantType[]
}

/**
 * Variante d'un produit (rouge / L…) identifiée par son SKU. `imageId` pointe
 * une image de la galerie (affichée quand la variante est choisie).
 */
export type ProductVariantType = {
  id: number
  sku: string
  isActive: boolean
  imageId: number | null
  // EAN/GTIN par variante (écart 5).
  gtin: string | null
  // Stock par variante (plan L98) : quantité disponible (informative, `null` =
  // inconnue) et statut (`in_stock`/`out_of_stock`/`on_order`, `null` = inconnu).
  stockQuantity: number | null
  stockStatus: ProductStockStatus | null
  attributeValueIds: number[]
}

/**
 * Variante de la fiche publique : + facettes résolues dans la locale active.
 */
export type ProductDetailVariantType = ProductVariantType & {
  attributes: ProductDetailAttributeType[]
}

/**
 * Conditionnement / logistique produit (écart 3), sérialisé pour le frontend.
 * Relation 1:1 avec le produit : rarement filtré, donc colonnes simples (pas
 * d'EAV, pas de facette). `outerCartonVolumeM3` est un décimal sérialisé en
 * chaîne par Lucid, comme les autres colonnes decimal du projet.
 */
export type ProductPackagingType = {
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

/**
 * Palier de prix : à partir de `minQuantity` pièces, `unitPrice` par pièce.
 * `variantId` null = palier du produit (toutes variantes). Décimal sérialisé
 * en chaîne par Lucid.
 */
export type ProductPriceTierType = {
  id: number
  variantId: number | null
  minQuantity: number
  unitPrice: string
  currency: string
}

/**
 * Fiche produit détaillée (catalogue public) : le produit localisé + un
 * résumé du fournisseur/catégorie et la liste des facettes résolues.
 */
export type ProductDetailType = ProductType & {
  supplier: { slug: string; name: string | null; country: string }
  category: { slug: string; name: string | null } | null
  attributes: ProductDetailAttributeType[]
  // Labels de conformité résolus dans la locale active (écart 4).
  certifications: CertificationType[]
  // Galerie ordonnée (par `position`). `imageUrl` reste l'image principale.
  images: ProductImageType[]
  // Variantes actives et grille de prix dégressive.
  variants: ProductDetailVariantType[]
  priceTiers: ProductPriceTierType[]
  // Fiches techniques PDF (typées par nature, écart 4).
  documents: ProductDocumentFile[]
  // Conditionnement / logistique (écart 3) ; `null` si non renseigné.
  packaging: ProductPackagingType | null
  // Marquage structuré (écart 2) : positions résolues (avec leurs techniques)
  // et grille de prix de marquage. Donnée de fiche, jamais un filtre.
  markingPositions: ProductMarkingPositionType[]
  markingPriceTiers: ProductMarkingPriceTierType[]
}

/**
 * Produit tel qu'exposé au formulaire d'édition fournisseur : traductions par
 * locale (les deux), facettes sélectionnées et galerie. Déclaré en `type`
 * (contrainte props Inertia).
 */
export type ProductEditType = {
  id: number
  slug: string
  /** Référence interne (lecture seule, dérivée). */
  reference: string
  supplierReference: string
  categoryId: number
  priceMin: string | null
  priceMax: string | null
  currency: string
  minQuantity: number | null
  originCountry: string | null
  madeInEurope: boolean
  isActive: boolean
  // Identité / classification (écart 5).
  brand: string | null
  hsCode: string | null
  isConfigurable: boolean
  lifecycleStatus: ProductLifecycleStatus
  releasedAt: string | null
  /**
   * Fin de validité des prix nets (`AAAA-MM-JJ`) : la plus proche de celles des
   * déclinaisons actives ; `null` = inconnue ou sans échéance.
   */
  priceValidUntil: string | null
  supplierCategoryRaw: string | null
  // Commercial (écart 7).
  leadTimeDays: number | null
  rushService: boolean
  rushLeadTimeDays: number | null
  // Médias (écart 8).
  videoUrl: string | null
  // Provenance dérivée (écart 9), lecture seule dans le formulaire.
  originZone: OriginZone | null
  // Conformité (écart 4) : saisies ; `isEco` dérivé, lecture seule.
  recycledContentPercent: number | null
  cautionComment: string | null
  isEco: boolean
  // Marquage structuré (écart 2) : le produit accepte-t-il un marquage ?
  printable: boolean
  // Labels de conformité sélectionnés (écart 4), par identifiant.
  certificationIds: number[]
  // Langue saisie par le fournisseur ; les autres sont générées (`isAuto`).
  sourceLocale: ContentLocale
  translations: Record<
    ContentLocale,
    {
      name: string
      description: string | null
      isAuto: boolean
      keywords: string[] | null
      marketingPoints: string[] | null
    }
  >
  attributeValueIds: number[]
  images: ProductImageType[]
  variants: ProductVariantType[]
  priceTiers: ProductPriceTierType[]
  documents: ProductDocumentFile[]
  // Conditionnement / logistique (écart 3) ; `null` si non renseigné.
  packaging: ProductPackagingType | null
  // Marquage structuré (écart 2) : positions (avec techniques) et grille de prix.
  markingPositions: ProductMarkingPositionType[]
  markingPriceTiers: ProductMarkingPriceTierType[]
  /** Manques signalés (image, traduction fr/en) : bandeau d'alerte du formulaire. */
  quality: ProductQualityReport
}

/**
 * Validité des prix nets d'une fiche (`products.price_valid_until`) au jour
 * donné : `valid` jusqu'à l'échéance incluse, `expired` ensuite.
 */
export type PriceValidityStatus = 'valid' | 'expired'

/**
 * Variante saisie. `imageId` : image **déjà en galerie** du produit.
 */
export interface ProductVariantInput {
  sku: string
  isActive?: boolean
  imageId?: number | null
  gtin?: string | null
  // Stock par variante (plan L98) : `undefined` = inchangé (comme `gtin`),
  // `null` = information effacée.
  stockQuantity?: number | null
  stockStatus?: ProductStockStatus | null
  // Données de flux fournisseur (import) : `undefined` = inchangé, `null` =
  // effacé. Les formulaires ne les envoient pas, donc ne les modifient pas.
  colorLabel?: string | null
  colorCode?: string | null
  pantone?: string | null
  /** Prochain réassort : date `AAAA-MM-JJ` et quantité attendue. */
  nextArrivalDate?: string | null
  nextArrivalQty?: number | null
  /** Fin de validité du prix net (`AAAA-MM-JJ`), écrasée à chaque import. */
  priceValidUntil?: string | null
  attributeValueIds?: number[]
}

/**
 * Palier saisi. `variantSku` absent/null = palier du produit ; sinon palier de
 * la variante portant ce SKU (résolu par le service).
 */
export interface ProductPriceTierInput {
  variantSku?: string | null
  minQuantity: number
  unitPrice: number
}

/**
 * Conditionnement / logistique saisi (écart 3). Tous les champs sont optionnels.
 * Dans le payload d'un produit, `packaging` **absent = inchangé** ; fourni, il
 * crée ou met à jour l'unique ligne 1:1 (les champs absents de l'objet fourni
 * sont remis à `null` — remplacement complet du bloc, pas un merge partiel). Un
 * bloc entièrement vide ne crée pas de ligne et retire celle existante. Le
 * volume est un nombre (décimal) ; les poids / quantités / dimensions sont des
 * entiers positifs.
 */
export interface ProductPackagingInput {
  packageType?: string | null
  unitGrossWeightG?: number | null
  innerCartonQty?: number | null
  outerCartonQty?: number | null
  outerCartonLengthMm?: number | null
  outerCartonWidthMm?: number | null
  outerCartonHeightMm?: number | null
  outerCartonGrossWeightG?: number | null
  outerCartonVolumeM3?: number | null
}

/**
 * Contenu saisi pour une locale (nom + description).
 */
export interface LocalizedProductContent {
  name: string
  description?: string | null
  // Mots-clés et arguments marketing par locale (écart 5).
  keywords?: string[] | null
  marketingPoints?: string[] | null
}

/**
 * Payload validé de création (formulaire fournisseur). `sourceLocale` est la
 * langue saisie : seule sa traduction est requise, les autres sont optionnelles
 * (les manquantes sont générées automatiquement). Les fichiers image sont
 * traités hors de ce type.
 */
export interface SupplierProductInput {
  categoryId: number
  /** Référence du produit chez le fournisseur (base de la référence interne). */
  supplierReference: string
  sourceLocale: ContentLocale
  translations: Partial<Record<ContentLocale, LocalizedProductContent>>
  priceMin?: number | null
  priceMax?: number | null
  currency?: string
  minQuantity?: number | null
  originCountry?: string | null
  madeInEurope?: boolean
  isActive?: boolean
  // Identité / classification (écart 5).
  brand?: string | null
  hsCode?: string | null
  isConfigurable?: boolean
  lifecycleStatus?: ProductLifecycleStatus
  releasedAt?: string | null
  supplierCategoryRaw?: string | null
  // Commercial (écart 7).
  leadTimeDays?: number | null
  rushService?: boolean
  rushLeadTimeDays?: number | null
  // Médias (écart 8).
  videoUrl?: string | null
  // Conformité (écart 4). `isEco` n'est PAS saisissable (dérivé).
  recycledContentPercent?: number | null
  cautionComment?: string | null
  certificationIds?: number[]
  attributeValueIds?: number[]
  variants?: ProductVariantInput[]
  priceTiers?: ProductPriceTierInput[]
  // Conditionnement / logistique (écart 3). Absent = inchangé.
  packaging?: ProductPackagingInput
  // Marquage structuré (écart 2) : le produit accepte-t-il un marquage ?
  printable?: boolean
  // Absent = inchangé ; tableau = remplace l'ensemble (positions + techniques).
  markingPositions?: ProductMarkingPositionInput[]
  // Absent = inchangé ; tableau = remplace l'ensemble (grille de prix de marquage).
  markingPriceTiers?: ProductMarkingPriceTierInput[]
}

/**
 * Payload validé de mise à jour : partiel. Un champ absent n'est pas modifié
 * (`attributeValueIds` absent = facettes conservées). Une seule locale peut être
 * corrigée sans renvoyer le produit.
 */
/**
 * Contexte de validation d'un produit fournisseur : fiche fournisseur de l'org
 * (`null` tant qu'elle n'existe pas) et produit modifié (`null` à la création),
 * pour le contrôle d'unicité de la référence fournisseur.
 */
export interface SupplierProductValidationMeta {
  supplierId: number | null
  productId: number | null
}

export interface SupplierProductUpdateInput {
  categoryId?: number
  supplierReference?: string
  sourceLocale?: ContentLocale
  translations?: Partial<Record<ContentLocale, Partial<LocalizedProductContent>>>
  priceMin?: number | null
  priceMax?: number | null
  currency?: string
  minQuantity?: number | null
  originCountry?: string | null
  madeInEurope?: boolean
  isActive?: boolean
  // Identité / classification (écart 5).
  brand?: string | null
  hsCode?: string | null
  isConfigurable?: boolean
  lifecycleStatus?: ProductLifecycleStatus
  releasedAt?: string | null
  supplierCategoryRaw?: string | null
  // Commercial (écart 7).
  leadTimeDays?: number | null
  rushService?: boolean
  rushLeadTimeDays?: number | null
  // Médias (écart 8).
  videoUrl?: string | null
  // Conformité (écart 4). `isEco` n'est PAS saisissable (dérivé).
  recycledContentPercent?: number | null
  cautionComment?: string | null
  // Absent = inchangé ; tableau = remplace l'ensemble des labels.
  certificationIds?: number[]
  attributeValueIds?: number[]
  // Absent = inchangé ; tableau = remplace l'ensemble (variantes par SKU).
  variants?: ProductVariantInput[]
  priceTiers?: ProductPriceTierInput[]
  // Conditionnement / logistique (écart 3). Absent = inchangé.
  packaging?: ProductPackagingInput
  // Marquage structuré (écart 2) : le produit accepte-t-il un marquage ?
  printable?: boolean
  // Absent = inchangé ; tableau = remplace l'ensemble (positions + techniques).
  markingPositions?: ProductMarkingPositionInput[]
  // Absent = inchangé ; tableau = remplace l'ensemble (grille de prix de marquage).
  markingPriceTiers?: ProductMarkingPriceTierInput[]
}

export interface CreateProductData {
  supplierId: number
  categoryId: number
  slug: string
  reference?: string | null
  priceMin?: number | null
  priceMax?: number | null
  currency?: string
  minQuantity?: number | null
  imageUrl?: string | null
  originCountry?: string | null
  madeInEurope?: boolean
  isActive?: boolean
  // Contenu traduit : au moins la locale par défaut.
  translations: Partial<Record<ContentLocale, { name: string; description?: string | null }>>
}

export interface UpdateProductData extends Partial<CreateProductData> {}
