import type Product from '#models/product'
import { BaseTransformer } from '@adonisjs/core/transformers'
import ProductImageTransformer from '#transformers/product_image_transformer'
import ProductVariantTransformer from '#transformers/product_variant_transformer'
import ProductPriceTierTransformer from '#transformers/product_price_tier_transformer'
import ProductDocumentTransformer from '#transformers/product_document_transformer'
import ProductPackagingTransformer from '#transformers/product_packaging_transformer'
import ProductMarkingPositionTransformer from '#transformers/product_marking_position_transformer'
import ProductMarkingPriceTierTransformer from '#transformers/product_marking_price_tier_transformer'
import type StorageObject from '#models/storage_object'
import { CONTENT_LOCALES, type ContentLocale, type Locale } from '#shared/types/i18n'
import { productQualityReport } from '#shared/helpers/product_quality'
import { isoDay } from '#shared/helpers/date'
import type { ProductEditType, ProductScalarAttributeInput } from '#shared/types/product'
import type ProductAttribute from '#models/product_attribute'

/**
 * Produit pour le formulaire d'édition fournisseur : traductions par locale
 * (les deux, vides si absentes), facettes sélectionnées et galerie. Requiert
 * `translations`, `attributeValues`, `productAttributes` (scalaires), `images`, `variants.attributes` et
 * `priceTiers` et `documents.storageObject` préchargés (cf. `findOwned`).
 */
export default class ProductEditTransformer extends BaseTransformer<Product> {
  constructor(
    resource: Product,
    protected documentUrl: (object: StorageObject) => string,
    protected locale: Locale,
    /** Caractéristiques obligatoires non renseignées (noms), cf. `SupplierProductService`. */
    protected missingAttributes: readonly string[] = []
  ) {
    super(resource)
  }

  toObject(): ProductEditType {
    const translations = {} as ProductEditType['translations']
    for (const locale of CONTENT_LOCALES) {
      const row = this.resource.translations.find((t) => t.locale === locale)
      translations[locale] = {
        name: row?.name ?? '',
        description: row?.description ?? null,
        isAuto: row?.isAuto ?? false,
        keywords: row?.keywords ?? null,
        marketingPoints: row?.marketingPoints ?? null,
      }
    }

    return {
      id: this.resource.id,
      slug: this.resource.slug,
      reference: this.resource.reference,
      supplierReference: this.resource.supplierReference,
      categoryId: this.resource.categoryId,
      sourceLocale: this.resource.sourceLocale as ContentLocale,
      priceMin: this.resource.priceMin,
      priceMax: this.resource.priceMax,
      currency: this.resource.currency,
      minQuantity: this.resource.minQuantity,
      originCountry: this.resource.originCountry,
      madeInEurope: this.resource.madeInEurope,
      isActive: this.resource.isActive,
      // Identité/classification (écart 5), commercial (écart 7), médias (écart 8).
      brand: this.resource.brand,
      hsCode: this.resource.hsCode,
      isConfigurable: this.resource.isConfigurable,
      lifecycleStatus: this.resource.lifecycleStatus,
      releasedAt: this.resource.releasedAt?.toISODate() ?? null,
      priceValidUntil: isoDay(this.resource.priceValidUntil),
      supplierCategoryRaw: this.resource.supplierCategoryRaw,
      leadTimeDays: this.resource.leadTimeDays,
      rushService: this.resource.rushService,
      rushLeadTimeDays: this.resource.rushLeadTimeDays,
      videoUrl: this.resource.videoUrl,
      // Provenance dérivée (écart 9), lecture seule.
      originZone: this.resource.originZone,
      // Conformité (écart 4) : saisies ; `isEco` dérivé (lecture seule).
      recycledContentPercent: this.resource.recycledContentPercent,
      cautionComment: this.resource.cautionComment,
      isEco: this.resource.isEco,
      // Marquage structuré (écart 2) : produit personnalisable ?
      printable: this.resource.printable,
      certificationIds: this.resource.certifications.map((certification) => certification.id),
      translations,
      attributeValueIds: this.resource.attributeValues.map((value) => value.id),
      // Valeurs scalaires (nombre, oui / non, texte) : `null` = non renseignée.
      attributeScalars: this.resource.productAttributes.map(scalarInput),
      images: this.resource.images.map((image) => new ProductImageTransformer(image).toObject()),
      variants: this.resource.variants.map((variant) =>
        new ProductVariantTransformer(variant).toObject()
      ),
      priceTiers: this.resource.priceTiers.map((tier) =>
        new ProductPriceTierTransformer(tier).toObject()
      ),
      documents: this.resource.documents.map((document) =>
        new ProductDocumentTransformer(document, this.documentUrl).toObject()
      ),
      // Conditionnement / logistique (écart 3), `null` si non renseigné.
      packaging: this.resource.packaging
        ? new ProductPackagingTransformer(this.resource.packaging).toObject()
        : null,
      // Marquage structuré (écart 2) : positions (avec techniques) + grille de prix.
      markingPositions: this.resource.markingPositions.map((position) =>
        new ProductMarkingPositionTransformer(position, this.locale).toObject()
      ),
      markingPriceTiers: this.resource.markingPriceTiers.map((tier) =>
        new ProductMarkingPriceTierTransformer(tier, this.locale).toObject()
      ),
      // Alertes qualité (non bloquantes) : galerie, variantes actives sans
      // image, texte fr/en, caractéristiques obligatoires, origine.
      quality: productQualityReport({
        imageCount: this.resource.images.length,
        variants: this.resource.variants,
        translations: this.resource.translations,
        originCountry: this.resource.originCountry,
        originZone: this.resource.originZone,
        missingAttributes: this.missingAttributes,
      }),
    }
  }
}

/** Valeur scalaire telle que le formulaire la saisit (décimal lu comme nombre). */
function scalarInput(row: ProductAttribute): ProductScalarAttributeInput {
  return {
    attributeId: row.attributeId,
    valueNumber: row.valueNumber === null ? null : Number(row.valueNumber),
    valueBoolean: row.valueBoolean,
    valueString: row.valueString,
  }
}
