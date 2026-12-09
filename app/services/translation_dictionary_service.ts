import i18nManager from '@adonisjs/i18n/services/main'
import type { ClientDictionary, Locale, Translations } from '#shared/types/i18n'
import {
  buildClientDictionary,
  translationsOnceKey,
  translationsUrl,
} from '#shared/helpers/i18n_dictionary'
import { dictionaryVersion } from '#shared/helpers/i18n_dictionary_version'

/**
 * Dictionnaires de traductions servis au navigateur (#330).
 *
 * Les fichiers `resources/lang` ne changent qu'au déploiement : chaque dictionnaire
 * (filtre `emails.*`, repli anglais, version) est calculé une seule fois par
 * process. Lié en singleton (`providers/i18n_provider.ts`) pour que ce cache vive
 * aussi longtemps que le process, et non le temps d'une requête.
 */
export default class TranslationDictionaryService {
  #cache = new Map<Locale, ClientDictionary>()

  /** Dictionnaire client de la locale, calculé au premier appel puis mis en cache. */
  for(locale: Locale): ClientDictionary {
    const cached = this.#cache.get(locale)
    if (cached) {
      return cached
    }

    const dictionary = this.#build(locale)
    this.#cache.set(locale, dictionary)
    return dictionary
  }

  /** URL versionnée du dictionnaire de la locale (cache HTTP immuable). */
  urlFor(locale: Locale): string {
    return translationsUrl(locale, this.for(locale).version)
  }

  /** Clé du prop Inertia `once` qui porte le dictionnaire de la locale. */
  onceKeyFor(locale: Locale): string {
    return translationsOnceKey(locale, this.for(locale).version)
  }

  /** Vide le cache (tests, rechargement des traductions). */
  clear(): void {
    this.#cache.clear()
  }

  #build(locale: Locale): ClientDictionary {
    const messages = buildClientDictionary(this.#raw(locale), this.#raw('en'))
    return { locale, version: dictionaryVersion(messages), messages }
  }

  #raw(locale: Locale): Translations {
    return i18nManager.getTranslationsFor(locale)
  }
}
