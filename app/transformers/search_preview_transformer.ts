import type Product from '#models/product'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { DEFAULT_LOCALE, type Locale } from '#shared/types/i18n'
import { resolveTranslation } from '#shared/helpers/translations'
import { productCardImageUrl } from '#shared/helpers/image_variant'
import type { SearchPreviewProductType } from '#shared/types/search'

/**
 * Produit de l'aperçu sous la barre de recherche : le strict nécessaire à une
 * ligne cliquable (nom localisé, vignette `card` ou original, prix d'appel). Suppose `translations`
 * préchargées.
 */
export default class SearchPreviewTransformer extends BaseTransformer<Product> {
  constructor(
    resource: Product,
    protected locale: Locale = DEFAULT_LOCALE
  ) {
    super(resource)
  }

  toObject(): SearchPreviewProductType {
    const translation = resolveTranslation(this.resource.translations, this.locale, {
      sourceLocale: this.resource.sourceLocale,
    })

    return {
      ...this.pick(this.resource, ['id', 'slug', 'priceMin', 'currency']),
      imageUrl: productCardImageUrl(this.resource),
      name: translation?.name ?? null,
    }
  }
}
