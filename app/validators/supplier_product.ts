import vine from '@vinejs/vine'
import db from '@adonisjs/lucid/services/db'
import type { FieldContext } from '@vinejs/vine/types'
import { SUPPLIER_REFERENCE_MAX_LENGTH } from '#shared/helpers/product_reference'
import type { SupplierProductValidationMeta } from '#shared/types/product'
import { CONTENT_LOCALES } from '#shared/types/i18n'
import { perContentLocale } from '#validators/localized_content'
import { PRODUCT_LIFECYCLE_STATUSES, PRODUCT_STOCK_STATUSES } from '#shared/types/product'
import { PRODUCT_QUALITY_FILTERS } from '#shared/types/product_quality'
import {
  MAX_NUMBER_ATTRIBUTE_VALUE,
  MAX_TEXT_ATTRIBUTE_LENGTH,
} from '#shared/helpers/product_attributes'

/** Listes par locale (écart 5) : mots-clés et arguments marketing. */
const localizedList = () =>
  vine.array(vine.string().trim().minLength(1).maxLength(120)).maxLength(30).optional().nullable()

/**
 * Contenu localisé d'un produit (fabrique : un nœud VineJS neuf par appel).
 */
const localizedContent = () =>
  vine.object({
    name: vine.string().minLength(2).maxLength(255).trim(),
    description: vine.string().maxLength(5000).trim().optional().nullable(),
    keywords: localizedList(),
    marketingPoints: localizedList(),
  })

/**
 * Contenu localisé en mise à jour : tout est optionnel (on peut corriger la
 * seule description d'une langue).
 */
const partialLocalizedContent = () =>
  vine.object({
    name: vine.string().minLength(2).maxLength(255).trim().optional(),
    description: vine.string().maxLength(5000).trim().optional().nullable(),
    keywords: localizedList(),
    marketingPoints: localizedList(),
  })

const sourceLocale = () => vine.enum(CONTENT_LOCALES)

/**
 * Variante : SKU unique par produit (contrôlé par le service), valeurs
 * d'attribut (couleur = rouge…) et image **déjà en galerie** (édition).
 */
const variantInput = () =>
  vine.object({
    sku: vine.string().minLength(1).maxLength(100).trim(),
    isActive: vine.boolean().optional(),
    imageId: vine.number().positive().optional().nullable(),
    // EAN/GTIN (8 à 14 chiffres) par variante (écart 5).
    gtin: vine
      .string()
      .trim()
      .regex(/^\d{8,14}$/)
      .optional()
      .nullable(),
    // Stock par variante (plan L98) : quantité entière >= 0 bornée (reste dans un
    // `integer` PostgreSQL) et statut parmi l'enum ; tout optionnel/nullable.
    stockQuantity: vine.number().withoutDecimals().min(0).max(1_000_000_000).optional().nullable(),
    stockStatus: vine.enum(PRODUCT_STOCK_STATUSES).optional().nullable(),
    attributeValueIds: vine.array(vine.number().positive()).optional(),
  })

/**
 * Palier de prix dégressif : `variantSku` absent = palier du produit.
 */
const priceTierInput = () =>
  vine.object({
    variantSku: vine.string().maxLength(100).trim().optional().nullable(),
    // Bornes : `min_quantity` reste dans un `integer` et `unit_price` dans
    // `numeric(12,4)` — sans quoi une saisie énorme lèverait un overflow (500)
    // qui perdrait toute la sauvegarde produit (cf. `boundedInt`).
    minQuantity: vine.number().withoutDecimals().positive().max(1_000_000),
    unitPrice: vine.number().positive().max(1_000_000),
  })

/**
 * Entier logistique borné (poids / quantité / dimension), optionnel. `min(1)`
 * (pas seulement « positif ») aligne la borne basse sur le formulaire ; `max`
 * garde la valeur dans un `integer` PostgreSQL — sans quoi une saisie énorme
 * lèverait un `out of range` (500) qui perdrait toute la sauvegarde produit.
 */
const boundedInt = (max: number) =>
  vine.number().withoutDecimals().min(1).max(max).optional().nullable()

/**
 * Conditionnement / logistique (écart 3) : tous les champs optionnels. Poids,
 * quantités et dimensions = entiers positifs **bornés** ; volume = décimal
 * positif borné (dans `numeric(12,4)`, min = pas de la colonne pour éviter un
 * arrondi silencieux à `0`). Un champ **absent de l'objet** `packaging` fourni
 * est remis à `null` (remplacement complet du bloc, pas un merge partiel) ; voir
 * `SupplierProductService.syncPackaging`.
 */
const packagingInput = () =>
  vine.object({
    packageType: vine.string().trim().maxLength(120).optional().nullable(),
    // Poids en grammes : jusqu'à 100 t.
    unitGrossWeightG: boundedInt(100_000_000),
    innerCartonQty: boundedInt(1_000_000),
    outerCartonQty: boundedInt(1_000_000),
    // Dimensions en mm : jusqu'à 100 m.
    outerCartonLengthMm: boundedInt(100_000),
    outerCartonWidthMm: boundedInt(100_000),
    outerCartonHeightMm: boundedInt(100_000),
    outerCartonGrossWeightG: boundedInt(100_000_000),
    // Volume m³ dans `numeric(12,4)` (≤ 99 999 999,9999) ; pas = 0,0001.
    outerCartonVolumeM3: vine.number().min(0.0001).max(100_000).optional().nullable(),
  })

/**
 * Technique possible sur une position de marquage (écart 2). `markingTechniqueId`
 * doit référencer une technique existante (contrôlé par le service). `maxColors`
 * borné (une impression dépasse rarement 16 couleurs) ; `defaultSetupCharge` est
 * un décimal positif borné (dans `numeric(12,4)`, pas = 0,0001).
 */
const markingPositionTechniqueInput = () =>
  vine.object({
    markingTechniqueId: vine.number().withoutDecimals().positive(),
    maxColors: vine.number().withoutDecimals().min(1).max(32).optional().nullable(),
    defaultSetupCharge: vine.number().min(0).max(1_000_000).optional().nullable(),
  })

/**
 * Position de marquage saisie (écart 2) : nom requis, dimensions max entières
 * positives optionnelles, gabarit (`templateDocumentId`, contrôlé par le service
 * = document du produit de type `marking_template`) et techniques possibles.
 * L'ordre du tableau donne la `position`.
 */
const markingPositionInput = () =>
  vine.object({
    name: vine.string().trim().minLength(1).maxLength(255),
    // Dimensions en mm : jusqu'à 100 m (comme les dimensions logistiques).
    maxWidthMm: boundedInt(100_000),
    maxHeightMm: boundedInt(100_000),
    templateDocumentId: vine.number().withoutDecimals().positive().optional().nullable(),
    techniques: vine.array(markingPositionTechniqueInput()).maxLength(32).optional(),
  })

/**
 * Palier de la grille de prix de marquage (écart 2) : quantité mini > 0, prix
 * unitaire >= 0, technique référencée (contrôlée par le service). La devise est
 * reprise du produit.
 */
const markingPriceTierInput = () =>
  vine.object({
    markingTechniqueId: vine.number().withoutDecimals().positive(),
    // Bornes : `min_quantity` reste dans un `integer` et `unit_price` dans
    // `numeric(12,4)` — sinon une saisie énorme lèverait un overflow (500) qui
    // annulerait toute la sauvegarde produit (cf. `boundedInt`, `defaultSetupCharge`).
    minQuantity: vine.number().withoutDecimals().positive().max(1_000_000),
    unitPrice: vine.number().min(0).max(1_000_000),
  })

/**
 * Valeur scalaire d'attribut (nombre, oui / non, texte) : seule la valeur du
 * type de l'attribut est lue, la validité par type est contrôlée à l'écriture.
 */
const attributeScalarInput = () =>
  vine.object({
    attributeId: vine.number().positive(),
    valueNumber: vine.number().min(0).max(MAX_NUMBER_ATTRIBUTE_VALUE).optional().nullable(),
    valueBoolean: vine.boolean().optional().nullable(),
    valueString: vine.string().trim().maxLength(MAX_TEXT_ATTRIBUTE_LENGTH).optional().nullable(),
  })

/**
 * Champs communs (colonnes neutres, facettes, galerie).
 */
const commonFields = () => ({
  priceMin: vine.number().positive().optional().nullable(),
  priceMax: vine.number().positive().optional().nullable(),
  currency: vine.string().maxLength(3).optional(),
  minQuantity: vine.number().positive().optional().nullable(),
  originCountry: vine.string().maxLength(2).optional().nullable(),
  madeInEurope: vine.boolean().optional(),
  isActive: vine.boolean().optional(),
  // Identité / classification (écart 5). `origin_zone` n'est PAS saisissable :
  // c'est une colonne dérivée (`ProductOriginService`).
  brand: vine.string().trim().maxLength(255).optional().nullable(),
  hsCode: vine
    .string()
    .trim()
    .regex(/^\d{6,10}$/)
    .optional()
    .nullable(),
  isConfigurable: vine.boolean().optional(),
  lifecycleStatus: vine.enum(PRODUCT_LIFECYCLE_STATUSES).optional(),
  releasedAt: vine
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  supplierCategoryRaw: vine.string().trim().maxLength(255).optional().nullable(),
  // Commercial (écart 7).
  leadTimeDays: vine.number().withoutDecimals().min(0).max(3650).optional().nullable(),
  rushService: vine.boolean().optional(),
  rushLeadTimeDays: vine.number().withoutDecimals().min(0).max(3650).optional().nullable(),
  // Médias (écart 8).
  videoUrl: vine.string().trim().url().maxLength(2048).optional().nullable(),
  // Conformité (écart 4). `is_eco` n'est PAS saisissable : colonne dérivée
  // (`ProductEcoService`), calculée au save et à l'indexation.
  recycledContentPercent: vine.number().withoutDecimals().min(0).max(100).optional().nullable(),
  cautionComment: vine.string().trim().maxLength(2000).optional().nullable(),
  certificationIds: vine.array(vine.number().positive()).optional(),
  attributeValueIds: vine.array(vine.number().positive()).optional(),
  // Valeurs scalaires (ADR 0009) : absent = inchangé, tableau = remplace celles des
  // attributs de la catégorie.
  attributeScalars: vine.array(attributeScalarInput()).maxLength(300).optional(),
  variants: vine.array(variantInput()).maxLength(100).optional(),
  priceTiers: vine.array(priceTierInput()).maxLength(50).optional(),
  // Conditionnement / logistique (écart 3). Absent = inchangé.
  packaging: packagingInput().optional(),
  // Marquage structuré (écart 2). `printable` = produit personnalisable ;
  // positions et grille de prix en remplacement d'ensemble (absent = inchangé).
  printable: vine.boolean().optional(),
  markingPositions: vine.array(markingPositionInput()).maxLength(20).optional(),
  markingPriceTiers: vine.array(markingPriceTierInput()).maxLength(100).optional(),
  images: vine
    .array(vine.file({ size: '5mb', extnames: ['jpg', 'jpeg', 'png', 'webp'] }))
    .maxLength(8)
    .optional(),
})

/**
 * La référence est libre chez ce fournisseur : aucun autre de ses produits ne
 * la porte. Sans fiche fournisseur encore créée (`supplierId` nul), aucun
 * produit ne peut entrer en collision.
 */
async function isSupplierReferenceFree(value: string, field: FieldContext): Promise<boolean> {
  const { supplierId, productId } = field.meta as SupplierProductValidationMeta
  if (supplierId === null) return true
  const row = await db
    .from('products')
    .where('products.supplier_id', supplierId)
    .where('products.supplier_reference', value)
    .if(productId !== null, (query) => query.whereNot('products.id', productId as number))
    .select('products.id')
    .first()
  return !row
}

/**
 * Référence du produit chez le fournisseur, unique chez ce fournisseur. Elle
 * n'entre pas dans la référence interne (`PFC-000123`) et reste privée.
 */
const supplierReference = () =>
  vine
    .string()
    .trim()
    .minLength(1)
    .maxLength(SUPPLIER_REFERENCE_MAX_LENGTH)
    .unique((_, value, field) => isSupplierReferenceFree(value, field))

/**
 * Création d'un produit fournisseur. `sourceLocale` est obligatoire ; seule la
 * traduction de cette langue est requise (contrôlé par le service), les autres
 * langues sont optionnelles et générées automatiquement si absentes.
 */
export const createSupplierProductValidator = vine
  .withMetaData<SupplierProductValidationMeta>()
  .create({
    categoryId: vine.number().positive(),
    supplierReference: supplierReference(),
    sourceLocale: sourceLocale(),
    translations: vine.object(perContentLocale(localizedContent)),
    ...commonFields(),
  })

/**
 * Mise à jour partielle : rien n'est obligatoire. Un champ absent n'est pas
 * modifié ; une seule langue peut être corrigée sans renvoyer le produit.
 * `removedImageIds` n'existe qu'à l'édition.
 */
export const updateSupplierProductValidator = vine
  .withMetaData<SupplierProductValidationMeta>()
  .create({
    categoryId: vine.number().positive().optional(),
    supplierReference: supplierReference().optional(),
    sourceLocale: sourceLocale().optional(),
    translations: vine.object(perContentLocale(partialLocalizedContent)).optional(),
    ...commonFields(),
    removedImageIds: vine.array(vine.number().positive()).optional(),
  })

/**
 * Filtres de la liste « Mes produits » (query string) : `quality` ne garde que
 * les produits publiés sans image ou sans texte fr/en ; `organization` désigne
 * l'organisation visée par une alerte. Valeur invalide : 422.
 */
export const supplierProductIndexValidator = vine.create({
  quality: vine.enum(PRODUCT_QUALITY_FILTERS).optional(),
  /** Organisation visée par le lien (alerte) : bascule proposée si ce n'est pas la courante. */
  organization: vine.number().withoutDecimals().min(1).optional(),
})
