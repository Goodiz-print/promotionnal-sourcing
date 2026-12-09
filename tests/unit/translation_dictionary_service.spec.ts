import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import i18nManager from '@adonisjs/i18n/services/main'
import TranslationDictionaryService from '#services/translation_dictionary_service'

/**
 * Le service ne lit que les fichiers `resources/lang` (via le gestionnaire i18n) :
 * aucune base nécessaire.
 */
test.group('TranslationDictionaryService', () => {
  test('dictionnaire de la locale, sans les textes des mails', async ({ assert }) => {
    const dictionary = new TranslationDictionaryService().for('fr')

    assert.equal(dictionary.locale, 'fr')
    assert.match(dictionary.version, /^[a-f0-9]{16}$/)
    assert.equal(
      dictionary.messages['landing.hero.titleWord1'],
      i18nManager.getTranslationsFor('fr')['landing.hero.titleWord1']
    )
    assert.isFalse(Object.keys(dictionary.messages).some((key) => key.startsWith('emails.')))
  })

  test('repli anglais pour un domaine absent de la locale', async ({ assert, cleanup }) => {
    // Aucune langue n'a de domaine manquant aujourd'hui : on simule un suédois sans
    // `privacy` (fichier pas encore validé), le cas que couvre le repli.
    const original = i18nManager.getTranslationsFor.bind(i18nManager)
    i18nManager.getTranslationsFor = (locale: string) => {
      const messages = original(locale)
      if (locale !== 'sv') return messages
      return Object.fromEntries(Object.entries(messages).filter(([k]) => !k.startsWith('privacy.')))
    }
    cleanup(() => {
      i18nManager.getTranslationsFor = original
    })

    const service = new TranslationDictionaryService()
    const english = service.for('en').messages
    const swedish = service.for('sv').messages
    const privacyKey = Object.keys(english).find((key) => key.startsWith('privacy.'))!

    assert.equal(swedish[privacyKey], english[privacyKey])
    assert.equal(swedish['common.nav.login'], original('sv')['common.nav.login'])
    assert.notEqual(swedish['common.nav.login'], english['common.nav.login'])
  })

  test('calcule une seule fois par locale (cache)', async ({ assert }) => {
    const service = new TranslationDictionaryService()
    const first = service.for('de')

    assert.strictEqual(service.for('de'), first)
    service.clear()
    assert.notStrictEqual(service.for('de'), first)
    assert.equal(service.for('de').version, first.version)
  })

  test('URL versionnée et clé once alignées sur la version', async ({ assert }) => {
    const service = new TranslationDictionaryService()
    const { version } = service.for('en')

    assert.equal(service.urlFor('en'), `/i18n/en/${version}`)
    assert.equal(service.onceKeyFor('en'), `translations:en:${version}`)
  })

  test('deux locales ont des versions différentes', async ({ assert }) => {
    const service = new TranslationDictionaryService()
    assert.notEqual(service.for('fr').version, service.for('en').version)
  })

  test('le conteneur le résout en singleton', async ({ assert }) => {
    const first = await app.container.make(TranslationDictionaryService)
    assert.strictEqual(await app.container.make(TranslationDictionaryService), first)
  })
})
