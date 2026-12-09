import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import TranslationDictionaryService from '#services/translation_dictionary_service'
import { DICTIONARY_CACHE_CONTROL } from '#shared/types/i18n'

/** Clé once et URL du dictionnaire d'une locale, telles que les annonce le serveur. */
async function dictionaryOf(locale: 'fr' | 'en') {
  const service = await app.container.make(TranslationDictionaryService)
  return {
    ...service.for(locale),
    onceKey: service.onceKeyFor(locale),
    url: service.urlFor(locale),
  }
}

/** Contenu JSON du `<script data-page="app">` d'une page rendue par le SSR. */
function serializedPage(html: string): string {
  const match = html.match(/<script data-page="app" type="application\/json">(.*?)<\/script>/s)
  return match?.[1] ?? ''
}

test.group('Dictionnaire de traductions — middleware Inertia (#330)', () => {
  test('visite standard : dictionnaire en prop once + URL versionnée', async ({
    client,
    assert,
  }) => {
    const fr = await dictionaryOf('fr')
    const response = await client.get('/fr').withInertia()

    response.assertStatus(200)
    response.assertInertiaPropsContains({ translationsUrl: fr.url })
    assert.equal(
      response.inertiaProps.translations['landing.hero.titleWord1'],
      fr.messages['landing.hero.titleWord1']
    )
    assert.deepEqual(response.body().onceProps[fr.onceKey], {
      prop: 'translations',
      expiresAt: null,
    })
  })

  test('le dictionnaire exclut les textes des mails', async ({ client, assert }) => {
    const response = await client.get('/fr').withInertia()

    const keys = Object.keys(response.inertiaProps.translations)
    assert.isAbove(keys.length, 0)
    assert.isFalse(keys.some((key) => key.startsWith('emails.')))
  })

  test('rechargement partiel only: [...] : pas de dictionnaire', async ({ client, assert }) => {
    const response = await client
      .get('/fr')
      .withInertiaPartialReload('marketing/home', ['flash'] as never[])

    response.assertStatus(200)
    assert.notProperty(response.inertiaProps, 'translations')
    assert.property(response.inertiaProps, 'translationsUrl')
  })

  test('navigation avec le dictionnaire déjà détenu : pas renvoyé', async ({ client, assert }) => {
    const fr = await dictionaryOf('fr')
    const response = await client
      .get('/fr/login')
      .withInertia()
      .header('X-Inertia-Except-Once-Props', fr.onceKey)

    response.assertStatus(200)
    assert.notProperty(response.inertiaProps, 'translations')
    response.assertInertiaPropsContains({ locale: 'fr', translationsUrl: fr.url })
  })

  test('changement de langue : le dictionnaire de la nouvelle locale est renvoyé', async ({
    client,
    assert,
  }) => {
    const fr = await dictionaryOf('fr')
    const en = await dictionaryOf('en')
    const response = await client
      .get('/en/login')
      .withInertia()
      .header('X-Inertia-Except-Once-Props', fr.onceKey)

    response.assertStatus(200)
    response.assertInertiaPropsContains({ locale: 'en', translationsUrl: en.url })
    assert.include(response.inertiaProps.translations['landing.hero.titleWord1'], 'Simplified')
    assert.property(response.body().onceProps, en.onceKey)
  })
})

test.group('Dictionnaire de traductions — HTML initial (#330)', () => {
  test('le HTML rendu par le SSR ne contient pas le dictionnaire', async ({ client, assert }) => {
    const fr = await dictionaryOf('fr')
    const response = await client.get('/fr')
    const html = response.text()
    const page = JSON.parse(serializedPage(html))

    response.assertStatus(200)
    assert.notProperty(page.props, 'translations')
    assert.equal(page.props.translationsUrl, fr.url)
    // Le texte est bien rendu côté serveur, avec le dictionnaire.
    assert.include(html, fr.messages['landing.hero.titleWord1'])
  })

  test('la home /fr pèse moins de 80 Ko de HTML', async ({ client, assert }) => {
    const response = await client.get('/fr')

    response.assertStatus(200)
    assert.isBelow(Buffer.byteLength(response.text()), 80 * 1024)
  })

  test('le layout précharge le dictionnaire versionné', async ({ client, assert }) => {
    const en = await dictionaryOf('en')
    const response = await client.get('/en/login')

    assert.include(
      response.text(),
      `<link rel="preload" href="${en.url}" as="fetch" crossorigin="anonymous" />`
    )
  })
})

test.group('Dictionnaire de traductions — GET /i18n/:locale/:version (#330)', () => {
  test('sert le dictionnaire avec un cache immuable', async ({ client, assert }) => {
    const en = await dictionaryOf('en')
    const response = await client.get(en.url)

    response.assertStatus(200)
    response.assertHeader('cache-control', DICTIONARY_CACHE_CONTROL)
    assert.deepEqual(response.body(), en.messages)
  })

  test('ne réécrit pas le cookie de langue (paramètre `lang`, pas `locale`)', async ({
    client,
    assert,
  }) => {
    const en = await dictionaryOf('en')
    const response = await client.get(en.url)

    response.assertStatus(200)
    assert.notProperty(response.cookies(), 'locale')
  })

  test('une version périmée redirige vers la version courante', async ({ client }) => {
    const fr = await dictionaryOf('fr')
    const response = await client.get('/i18n/fr/0000000000000000').redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', fr.url)
  })

  test('une locale non supportée renvoie 404', async ({ client }) => {
    const response = await client.get('/i18n/ru/0000000000000000')

    response.assertStatus(404)
  })

  test('une version mal formée ne correspond à aucune route', async ({ client }) => {
    const response = await client.get('/i18n/fr/latest')

    response.assertStatus(404)
  })
})
