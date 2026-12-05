import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import ImageSearchService from '#services/image_search_service'
import {
  ImageDescriptionFailedError,
  ImageSearchDisabledError,
  InvalidImageError,
} from '#exceptions/image_search_errors'
import { imageSearchValidator } from '#validators/image_search'
import { imageSearchQuery } from '#shared/helpers/image_search'

/** Message montré à l'acheteur pour chaque échec attendu de l'envoi d'une photo. */
const ERROR_MESSAGES = [
  [ImageSearchDisabledError, 'products.imageSearch.disabled'],
  [InvalidImageError, 'products.imageSearch.invalid'],
  [ImageDescriptionFailedError, 'products.imageSearch.failed'],
] as const

/**
 * Recherche par image : reçoit la photo, ouvre une session de recherche (vecteur
 * et filtres déduits, jamais la photo), puis redirige vers le catalogue dont
 * l'URL porte le jeton de la session (`image=<uuid>`) et les filtres déduits.
 * Réservé aux utilisateurs connectés à l'e-mail vérifié (coût des appels IA).
 */
@inject()
export default class ProductImageSearchController {
  constructor(private imageSearch: ImageSearchService) {}

  async store({ request, response, session, i18n, auth }: HttpContext) {
    const { image } = await request.validateUsing(imageSearchValidator)

    try {
      const started = await this.imageSearch.start(image, auth.getUserOrFail(), i18n.locale)
      return response
        .redirect()
        .toRoute('products.index', { locale: i18n.locale }, { qs: imageSearchQuery(started) })
    } catch (error) {
      const known = ERROR_MESSAGES.find(([ErrorClass]) => error instanceof ErrorClass)
      if (!known) throw error
      session.flash('error', i18n.t(known[1]))
      return response.redirect().back()
    }
  }
}
