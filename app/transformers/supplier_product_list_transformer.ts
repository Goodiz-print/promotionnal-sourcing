import ProductTransformer from '#transformers/product_transformer'
import { productQualityReport } from '#shared/helpers/product_quality'
import type { SupplierProductListItemType } from '#shared/types/product'

/**
 * Ligne de la liste « Mes produits » du fournisseur : le produit (cf.
 * `ProductTransformer`), ses manques (image, traduction fr/en) et la référence
 * du fournisseur, jamais montrée aux acheteurs. Requiert
 * `translations`, `images` et `variants` préchargés (cf. `listForOrg`).
 */
export default class SupplierProductListTransformer extends ProductTransformer {
  toObject(): SupplierProductListItemType {
    const { issues } = productQualityReport({
      imageCount: this.resource.images.length,
      variants: this.resource.variants,
      translations: this.resource.translations,
    })
    return {
      ...super.toObject(),
      qualityIssues: issues,
      supplierReference: this.resource.supplierReference,
    }
  }
}
