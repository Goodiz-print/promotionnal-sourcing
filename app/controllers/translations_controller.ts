import type { HttpContext } from '@adonisjs/core/http'
import { inject } from '@adonisjs/core'
import TranslationDictionaryService from '#services/translation_dictionary_service'
import { DICTIONARY_CACHE_CONTROL, isSupportedLocale } from '#shared/types/i18n'

/**
 * Dictionnaire de traductions d'une locale (#330), chargé une fois par le
 * navigateur au lieu d'être embarqué dans chaque page. Réponse JSON : c'est une
 * ressource statique versionnée (comme un asset), pas une route d'écran Inertia.
 */
@inject()
export default class TranslationsController {
  constructor(private dictionaries: TranslationDictionaryService) {}

  async show({ params, response }: HttpContext) {
    const locale = params.lang
    if (!isSupportedLocale(locale)) {
      return response.notFound({ message: 'Unknown locale' })
    }

    const dictionary = this.dictionaries.for(locale)
    // Version périmée (page ouverte avant un déploiement) : on renvoie vers la
    // version courante ; le navigateur, qui voit la redirection, recharge le
    // document pour retrouver un HTML de la même version (cf. initial_translations).
    if (params.version !== dictionary.version) {
      return response.redirect(this.dictionaries.urlFor(locale))
    }

    response.header('Cache-Control', DICTIONARY_CACHE_CONTROL)
    return response.json(dictionary.messages)
  }
}
