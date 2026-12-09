import { test } from '@japa/runner'
import {
  buildClientDictionary,
  hasTranslations,
  shouldReloadForStaleDictionary,
  missingFallbackNamespaces,
  namespaceOf,
  translationsOnceKey,
  translationsUrl,
  withTranslations,
  withoutServerOnlyMessages,
  withoutTranslations,
} from '#shared/helpers/i18n_dictionary'
import { dictionaryVersion } from '#shared/helpers/i18n_dictionary_version'
import { DICTIONARY_VERSION_LENGTH, DICTIONARY_VERSION_PATTERN } from '#shared/types/i18n'

test.group('i18n_dictionary — construction', () => {
  test('namespaceOf lit le domaine d’une clé plate', ({ assert }) => {
    assert.equal(namespaceOf('landing.hero.title'), 'landing')
    assert.equal(namespaceOf('solo'), 'solo')
  })

  test('withoutServerOnlyMessages retire les textes des mails', ({ assert }) => {
    const messages = { 'emails.reset.subject': 'Sujet', 'common.ok': 'OK', 'emailsLike.x': 'X' }
    assert.deepEqual(withoutServerOnlyMessages(messages), {
      'common.ok': 'OK',
      'emailsLike.x': 'X',
    })
  })

  test('missingFallbackNamespaces liste les domaines de repli absents', ({ assert }) => {
    const messages = { 'legal.title': 'Mentions', 'common.ok': 'OK' }
    assert.deepEqual(missingFallbackNamespaces(messages), [
      'privacy',
      'admin',
      'notifications',
      'order',
    ])
  })

  test('buildClientDictionary complète par l’anglais les seuls domaines manquants', ({
    assert,
  }) => {
    const own = { 'common.ok': 'D’accord', 'legal.title': 'Mentions', 'emails.x': 'Mail' }
    const english = {
      'common.ok': 'OK',
      'common.extra': 'Extra',
      'legal.title': 'Legal notice',
      'privacy.title': 'Privacy',
      'emails.x': 'Mail',
    }

    assert.deepEqual(buildClientDictionary(own, english), {
      'common.ok': 'D’accord',
      'legal.title': 'Mentions',
      'privacy.title': 'Privacy',
    })
  })

  test('buildClientDictionary renvoie la locale seule quand rien ne manque', ({ assert }) => {
    const own = Object.fromEntries(
      ['legal', 'privacy', 'admin', 'notifications', 'order'].map((ns) => [`${ns}.t`, ns])
    )
    assert.deepEqual(buildClientDictionary(own, { 'common.ok': 'OK' }), own)
  })
})

test.group('i18n_dictionary — adresses et page', () => {
  test('clé once et URL portent la locale et la version', ({ assert }) => {
    assert.equal(translationsOnceKey('fr', 'abc'), 'translations:fr:abc')
    assert.equal(translationsUrl('en', 'abc'), '/i18n/en/abc')
  })

  test('withoutTranslations sépare le dictionnaire sans muter la page', ({ assert }) => {
    const page = { component: 'home', props: { locale: 'fr', translations: { 'a.b': 'c' } } }
    const result = withoutTranslations(page)

    assert.deepEqual(result.translations, { 'a.b': 'c' })
    assert.deepEqual(result.page, { component: 'home', props: { locale: 'fr' } })
    assert.property(page.props, 'translations')
  })

  test('withoutTranslations sur une page sans dictionnaire', ({ assert }) => {
    const result = withoutTranslations({ props: { locale: 'fr' } })
    assert.isUndefined(result.translations)
    assert.deepEqual(result.page.props, { locale: 'fr' })
  })

  test('withTranslations réinjecte le dictionnaire', ({ assert }) => {
    const page = { component: 'home', props: { locale: 'fr' } }
    assert.deepEqual(withTranslations(page, { 'a.b': 'c' }).props, {
      locale: 'fr',
      translations: { 'a.b': 'c' },
    })
    assert.notProperty(page.props, 'translations')
  })
})

test.group('i18n_dictionary_version', () => {
  test('version courte, hexadécimale et stable', ({ assert }) => {
    const version = dictionaryVersion({ 'a.b': 'c' })
    assert.match(version, /^[a-f0-9]{16}$/)
    assert.equal(dictionaryVersion({ 'a.b': 'c' }), version)
  })

  test('indépendante de l’ordre des clés', ({ assert }) => {
    assert.equal(
      dictionaryVersion({ 'a.b': '1', 'c.d': '2' }),
      dictionaryVersion({ 'c.d': '2', 'a.b': '1' })
    )
  })

  test('change dès qu’un message change', ({ assert }) => {
    assert.notEqual(dictionaryVersion({ 'a.b': '1' }), dictionaryVersion({ 'a.b': '2' }))
  })
})

test.group('i18n_dictionary — amorçage client', () => {
  test('hasTranslations détecte le dictionnaire dans la page', ({ assert }) => {
    assert.isTrue(hasTranslations({ props: { translations: {} } }))
    assert.isFalse(hasTranslations({ props: { locale: 'fr' } }))
  })

  test('shouldReloadForStaleDictionary : une seule fois par URL demandée', ({ assert }) => {
    assert.isTrue(shouldReloadForStaleDictionary(null, '/i18n/fr/a'))
    assert.isTrue(shouldReloadForStaleDictionary('/i18n/fr/a', '/i18n/fr/b'))
    assert.isFalse(shouldReloadForStaleDictionary('/i18n/fr/a', '/i18n/fr/a'))
  })

  test('le motif de version accepte exactement la longueur produite', ({ assert }) => {
    const version = dictionaryVersion({ 'a.b': 'c' })
    assert.lengthOf(version, DICTIONARY_VERSION_LENGTH)
    assert.isTrue(DICTIONARY_VERSION_PATTERN.test(version))
    assert.isFalse(DICTIONARY_VERSION_PATTERN.test(`${version}0`))
    assert.isFalse(DICTIONARY_VERSION_PATTERN.test('latest'))
  })
})
