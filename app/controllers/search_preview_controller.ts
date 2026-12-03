import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import ProductSearchService from '#services/product_search_service'
import SearchPreviewTransformer from '#transformers/search_preview_transformer'
import { searchPreviewValidator } from '#validators/search_preview'
import type { Locale } from '#shared/types/i18n'
import { SEARCH_PREVIEW_LIMIT, type SearchPreviewType } from '#shared/types/search'

/**
 * Aperçu de la barre de recherche globale : les premiers produits d'un terme,
 * pendant la frappe, sans quitter la page en cours. Lecture seule en JSON (la
 * barre vit dans la topbar de toutes les pages : ce n'est pas une prop de page
 * Inertia). Non journalisé : seule la recherche validée dans le catalogue compte.
 */
@inject()
export default class SearchPreviewController {
  constructor(private productSearch: ProductSearchService) {}

  async show({ request, i18n }: HttpContext): Promise<SearchPreviewType> {
    const { q } = await request.validateUsing(searchPreviewValidator, { data: request.qs() })
    const locale = i18n.locale as Locale

    const preview = await this.productSearch.preview(q, SEARCH_PREVIEW_LIMIT)
    return {
      products: (preview?.products ?? []).map((product) =>
        new SearchPreviewTransformer(product, locale).toObject()
      ),
      total: preview?.total ?? 0,
      unavailable: preview === null,
    }
  }
}
