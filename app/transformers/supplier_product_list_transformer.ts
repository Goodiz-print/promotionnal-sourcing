import ProductTransformer from '#transformers/product_transformer'
import { productQualityReport, stringListOf } from '#shared/helpers/product_quality'
import type { SupplierProductListItemType } from '#shared/types/product'

/**
 * Ligne de la liste « Mes produits » du fournisseur : le produit (cf.
 * `ProductTransformer`), ses manques (image, traduction fr/en, caractéristique
 * obligatoire, origine) et la référence du fournisseur, jamais montrée aux
 * acheteurs. Requiert `translations`, `images` et `variants` préchargés, et
 * `$extras.missing_attribute_slugs` (cf. `listForOrg` ; absent = rien ne manque).
 */
export default class SupplierProductListTransformer extends ProductTransformer {
  toObject(): SupplierProductListItemType {
    const { issues } = productQualityReport({
      imageCount: this.resource.images.length,
      variants: this.resource.variants,
      translations: this.resource.translations,
      originCountry: this.resource.originCountry,
      originZone: this.resource.originZone,
      missingAttributes: stringListOf(this.resource.$extras.missing_attribute_slugs),
    })
    return {
      ...super.toObject(),
      qualityIssues: issues,
      supplierReference: this.resource.supplierReference,
    }
  }
}
