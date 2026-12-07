import { test } from '@japa/runner'
import Product from '#models/product'
import SearchEvent from '#models/search_event'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { useDatabase } from '#tests/utils/setup'
import { SEARCH_PREVIEW_LIMIT } from '#shared/types/search'

async function ids(...slugs: string[]): Promise<number[]> {
  const products = await Product.query().whereIn('slug', slugs)
  return slugs.map((slug) => products.find((product) => product.slug === slug)!.id)
}

/**
 * Aperçu de la barre de recherche globale (`GET /:locale/search/preview`) :
 * lecture JSON publique des premiers produits d'un terme.
 */
test.group('Recherche — aperçu de la barre', (group) => {
  useDatabase(group, { seed: 'full' })

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  test('renvoie les premiers produits localisés et le total, sans authentification', async ({
    client,
    assert,
  }) => {
    const [first, second] = await ids('crayon-hb-rouge', 'crayon-hb-bleu')
    handle.engine.hits = { ids: [first, second], total: 14 }

    const response = await client.get('/fr/search/preview').qs({ q: 'crayon' })

    response.assertStatus(200)
    const body = response.body()
    assert.equal(body.total, 14)
    assert.isFalse(body.unavailable)
    assert.deepEqual(
      body.products.map((product: { slug: string }) => product.slug),
      ['crayon-hb-rouge', 'crayon-hb-bleu']
    )
    assert.sameMembers(Object.keys(body.products[0]), [
      'id',
      'slug',
      'name',
      'imageUrl',
      'priceMin',
      'currency',
    ])
    assert.isString(body.products[0].name)
    assert.equal(handle.engine.requests[0].perPage, SEARCH_PREVIEW_LIMIT)
    assert.deepEqual(handle.engine.requests[0].filter, {})
  })

  test('le nom suit la langue de l’URL', async ({ client, assert }) => {
    const [id] = await ids('crayon-hb-bleu')
    handle.engine.hits = { ids: [id], total: 1 }
    const product = await Product.findOrFail(id)
    await product.load('translations')
    const nameIn = (locale: string) =>
      product.translations.find((translation) => translation.locale === locale)!.name

    const fr = await client.get('/fr/search/preview').qs({ q: 'crayon' })
    const en = await client.get('/en/search/preview').qs({ q: 'pencil' })

    assert.equal(fr.body().products[0].name, nameIn('fr'))
    assert.equal(en.body().products[0].name, nameIn('en'))
  })

  test('un terme trop court ou absent est refusé (422)', async ({ client }) => {
    const short = await client.get('/fr/search/preview').qs({ q: 'a' }).accept('json')
    short.assertStatus(422)

    const missing = await client.get('/fr/search/preview').accept('json')
    missing.assertStatus(422)
  })

  test('moteur injoignable : l’aperçu le signale, sans erreur', async ({ client, assert }) => {
    handle.engine.hits = new Error('connect ECONNREFUSED')

    const response = await client.get('/fr/search/preview').qs({ q: 'crayon' })

    response.assertStatus(200)
    assert.deepEqual(response.body(), { products: [], total: 0, unavailable: true })
  })

  test('l’aperçu n’est pas journalisé', async ({ client, assert }) => {
    handle.engine.hits = { ids: await ids('crayon-hb-bleu'), total: 1 }

    await client.get('/fr/search/preview').qs({ q: 'crayon' })

    assert.lengthOf(await SearchEvent.all(), 0)
  })
})
