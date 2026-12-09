import type { ApplicationService } from '@adonisjs/core/types'
import TranslationDictionaryService from '#services/translation_dictionary_service'

/**
 * Le service des dictionnaires garde un cache par locale (#330) : singleton, pour
 * que le dictionnaire ne soit calculé qu'une fois par process.
 */
export default class I18nProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton(TranslationDictionaryService, () => {
      return new TranslationDictionaryService()
    })
  }
}
