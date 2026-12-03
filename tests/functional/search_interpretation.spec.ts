import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import aiConfig from '#config/ai'
import Attribute from '#models/attribute'
import Category from '#models/category'
import Certification from '#models/certification'
import SearchInterpretationService from '#services/search/search_interpretation_service'
import SearchReferenceService from '#services/search/search_reference_service'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { rawInterpretation, useFakeInterpreter } from '#tests/utils/fake_search_query_interpreter'
import { useDatabase } from '#tests/utils/setup'

const PHRASE = 'crayon moins de 2 € fabriqué en Europe'

async function aiCalls() {
  return db.from('ai_calls').where('service', 'search_interpretation').orderBy('id')
}

async function categoryId(slug: string): Promise<number> {
  const category = await Category.findByOrFail('slug', slug)
  return category.id
}

async function firstCategory(): Promise<{ id: number; label: string }> {
  const category = await Category.query().preload('translations').orderBy('id').firstOrFail()
  return {
    id: category.id,
    label: category.translations.find((translation) => translation.locale === 'fr')!.name,
  }
}

test.group('Recherche — référentiel de l’interprétation', (group) => {
  useDatabase(group, { seed: 'full' })

  test('vocabulary liste catégories, matières, couleurs, labels et techniques localisés', async ({
    assert,
  }) => {
    const reference = await app.container.make(SearchReferenceService)
    const category = await firstCategory()
    const material = await Attribute.query()
      .where('slug', 'material')
      .preload('values')
      .firstOrFail()
    const color = await Attribute.query().where('slug', 'color').preload('values').firstOrFail()

    const categories = await Category.all()
    const certifications = await Certification.all()

    const vocabulary = await reference.vocabulary('fr')

    assert.deepInclude(vocabulary.categories, category)
    assert.lengthOf(vocabulary.categories, categories.length)
    assert.sameMembers(
      vocabulary.materials.map((entry) => entry.id),
      material.values.map((value) => value.id)
    )
    assert.sameMembers(
      vocabulary.colors.map((entry) => entry.id),
      color.values.map((value) => value.id)
    )
    assert.lengthOf(vocabulary.certifications, certifications.length)
    assert.isAbove(vocabulary.markingTechniques.length, 0)
    assert.deepEqual(vocabulary.originZones, ['france', 'europe', 'other'])
    assert.isTrue(vocabulary.categories.every((entry) => typeof entry.label === 'string'))
  })

  test('un libellé absent dans la langue demandée est pris dans la langue source', async ({
    assert,
  }) => {
    const reference = await app.container.make(SearchReferenceService)
    const category = await firstCategory()
    await db
      .from('category_translations')
      .where('category_id', category.id)
      .whereNot('locale', 'fr')
      .delete()

    const vocabulary = await reference.vocabulary('en')

    assert.deepInclude(vocabulary.categories, category)
  })

  test('labels rend les libellés des seules entités référencées', async ({ assert }) => {
    const reference = await app.container.make(SearchReferenceService)
    const category = await firstCategory()
    const certification = await Certification.findByOrFail('slug', 'gots')

    const labels = await reference.labels(
      {
        categoryId: category.id,
        attributeValueIds: [],
        certificationIds: [certification.id],
        markingTechniqueIds: [],
      },
      'fr'
    )

    assert.deepEqual(labels.categories, { [category.id]: category.label })
    assert.deepEqual(Object.keys(labels.certifications), [String(certification.id)])
    assert.deepEqual(labels.attributeValues, {})
    assert.deepEqual(labels.markingTechniques, {})
  })

  test('chips libelle les pastilles des filtres actifs', async ({ assert }) => {
    const reference = await app.container.make(SearchReferenceService)
    const category = await firstCategory()

    const chips = await reference.chips(
      { ...EMPTY_CATALOGUE_FILTERS, categoryId: category.id, priceMax: 2, originZones: ['france'] },
      'fr'
    )

    assert.deepEqual(
      chips.map((chip) => [chip.kind, chip.label, chip.amount, chip.value]),
      [
        ['category', category.label, null, null],
        ['priceMax', null, 2, null],
        ['originZone', null, null, 'france'],
      ]
    )
    assert.deepEqual(await reference.chips(EMPTY_CATALOGUE_FILTERS, 'fr'), [])
  })
})

test.group('Recherche — interprétation de la requête (service)', (group) => {
  useDatabase(group, { seed: 'full' })
  const fake = useFakeInterpreter(group)

  const service = () => app.container.make(SearchInterpretationService)

  async function interpret(query: string | null, locale = 'fr') {
    const interpretation = await service()
    return interpretation.interpret(query, locale)
  }

  async function apply(filters: ProductDirectoryFilters) {
    const interpretation = await service()
    return interpretation.apply(filters, 'fr')
  }

  test('extrait les filtres, donne le référentiel au modèle et trace l’appel', async ({
    assert,
  }) => {
    const crayons = await categoryId('crayon')
    fake.interpreter.response = rawInterpretation({
      term: 'crayon',
      categoryId: crayons,
      priceMax: 2,
      originZones: ['france', 'europe'],
    })

    const interpretation = await interpret(PHRASE)

    assert.deepEqual(interpretation, {
      term: 'crayon',
      filters: {
        categoryId: crayons,
        priceMax: 2,
        moqMax: null,
        leadTimeMax: null,
        originZones: ['france', 'europe'],
        attributeValueIds: [],
        certificationIds: [],
        markingTechniqueIds: [],
        ecoOnly: false,
      },
    })
    const [call] = fake.interpreter.calls
    assert.equal(call.query, PHRASE)
    assert.equal(call.locale, 'fr')
    assert.isTrue(call.vocabulary.categories.some((entry) => entry.id === crayons))
    assert.instanceOf(call.signal, AbortSignal)

    const [logged] = await aiCalls()
    assert.equal(logged.service, 'search_interpretation')
    assert.equal(logged.model, 'fake-interpreter')
    assert.equal(logged.status, 'success')
    assert.equal(logged.source_locale, 'fr')
    assert.equal(logged.prompt_tokens, 120)
    assert.equal(logged.completion_tokens, 30)
    assert.isNull(logged.entity)
    assert.isNull(logged.error)
    // La phrase de l'acheteur n'est jamais écrite dans le journal des appels.
    assert.notInclude(JSON.stringify(logged), 'crayon')
  })

  test('fonction coupée : aucun appel', async ({ assert }) => {
    aiConfig.search.enabled = false

    const interpretation = await service()

    assert.isNull(await interpretation.interpret(PHRASE, 'fr'))
    assert.isFalse(interpretation.enabled)
    assert.lengthOf(fake.interpreter.calls, 0)
    assert.lengthOf(await aiCalls(), 0)
  })

  test('sans clé du fournisseur : aucun appel', async ({ assert }) => {
    aiConfig[aiConfig.provider].apiKey = undefined

    assert.isNull(await interpret(PHRASE))
    assert.lengthOf(fake.interpreter.calls, 0)
  })

  test('moins de trois mots, ou pas de terme : aucun appel', async ({ assert }) => {
    const interpretation = await service()

    assert.isNull(await interpretation.interpret('crayon bleu', 'fr'))
    assert.isNull(await interpretation.interpret('  ', 'fr'))
    assert.isNull(await interpretation.interpret(null, 'fr'))
    assert.lengthOf(fake.interpreter.calls, 0)
  })

  test('la même requête n’appelle le modèle qu’une fois (cache par requête et langue)', async ({
    assert,
  }) => {
    fake.interpreter.response = rawInterpretation({ term: 'crayon', priceMax: 2 })
    const interpretation = await service()

    const first = await interpretation.interpret(PHRASE, 'fr')
    const again = await interpretation.interpret(`  ${PHRASE.toUpperCase()} `, 'fr')
    assert.deepEqual(again, first)
    assert.lengthOf(fake.interpreter.calls, 1)
    assert.lengthOf(await aiCalls(), 1)

    // Autre langue : autre référentiel, autre appel.
    await interpretation.interpret(PHRASE, 'en')
    assert.lengthOf(fake.interpreter.calls, 2)
  })

  test('les identifiants hors référentiel rendus par le modèle sont écartés', async ({
    assert,
  }) => {
    fake.interpreter.response = rawInterpretation({
      term: 'crayon',
      categoryId: 999_999,
      certificationIds: [999_999],
      priceMax: -1,
      originZones: ['mars'],
    })

    const interpretation = await interpret(PHRASE)

    assert.isNull(interpretation!.filters.categoryId)
    assert.isNull(interpretation!.filters.priceMax)
    assert.deepEqual(interpretation!.filters.certificationIds, [])
    assert.deepEqual(interpretation!.filters.originZones, [])
  })

  test('échec du fournisseur : pas d’interprétation, appel tracé en échec, rien en cache', async ({
    assert,
  }) => {
    fake.interpreter.response = new Error('provider down')
    const interpretation = await service()

    assert.isNull(await interpretation.interpret(PHRASE, 'fr'))

    const [logged] = await aiCalls()
    assert.equal(logged.status, 'failed')
    assert.equal(logged.error, 'provider down')
    assert.equal(fake.cache.size, 0)

    // Le fournisseur revient : la requête est retentée.
    fake.interpreter.response = rawInterpretation({ term: 'crayon', priceMax: 2 })
    const retried = await interpretation.interpret(PHRASE, 'fr')
    assert.equal(retried!.filters.priceMax, 2)
    assert.lengthOf(fake.interpreter.calls, 2)
  })

  test('réponse inexploitable : pas d’interprétation, appel tracé en échec', async ({ assert }) => {
    fake.interpreter.response = 'pas un objet'

    assert.isNull(await interpret(PHRASE))

    const [logged] = await aiCalls()
    assert.equal(logged.status, 'failed')
    assert.equal(logged.error, 'invalid shape')
  })

  test('délai dépassé : repli sur la recherche simple, appel interrompu et tracé', async ({
    assert,
  }) => {
    aiConfig.search.timeoutMs = 20
    fake.interpreter.delayMs = 300
    fake.interpreter.response = rawInterpretation({ term: 'crayon', priceMax: 2 })
    const startedAt = Date.now()

    const interpretation = await interpret(PHRASE)

    assert.isNull(interpretation)
    assert.isBelow(Date.now() - startedAt, 250)
    assert.isTrue(fake.interpreter.calls[0].signal!.aborted)
    const [logged] = await aiCalls()
    assert.equal(logged.status, 'failed')
    assert.match(logged.error, /timed out after 20 ms/)
    assert.equal(fake.cache.size, 0)
  })

  test('apply ajoute les filtres extraits à ceux de l’URL', async ({ assert }) => {
    fake.interpreter.response = rawInterpretation({ term: 'crayon', priceMax: 2 })
    const filters = { ...EMPTY_CATALOGUE_FILTERS, search: PHRASE, newOnly: true }

    const applied = await apply(filters)

    assert.deepEqual(applied, { ...filters, search: 'crayon', priceMax: 2 })
  })

  test('apply rend les filtres tels quels quand rien n’est interprété', async ({ assert }) => {
    fake.interpreter.response = new Error('provider down')
    const filters = { ...EMPTY_CATALOGUE_FILTERS, search: PHRASE }

    assert.strictEqual(await apply(filters), filters)
  })
})

test.group('Recherche — interprétation à la validation (catalogue)', (group) => {
  useDatabase(group, { seed: 'full' })
  const fake = useFakeInterpreter(group)

  let handle: FakeEngineHandle
  group.each.setup(() => {
    handle = installFakeEngine()
    return () => handle.restore()
  })

  const location = (response: { header(name: string): string | undefined }) =>
    new URL(response.header('location')!, 'http://local')

  test('`interpret=1` redirige vers l’URL qui porte terme résiduel et filtres', async ({
    client,
    assert,
  }) => {
    const crayons = await categoryId('crayon')
    fake.interpreter.response = rawInterpretation({
      term: 'crayon',
      categoryId: crayons,
      priceMax: 2,
      originZones: ['france', 'europe'],
    })

    const response = await client
      .get('/fr/products')
      .qs({ search: PHRASE, interpret: '1', sort: 'price_asc', newOnly: 'true' })
      .redirects(0)

    response.assertStatus(302)
    const target = location(response)
    assert.equal(target.pathname, '/fr/products')
    assert.equal(target.searchParams.get('search'), 'crayon')
    assert.equal(target.searchParams.get('categoryId'), String(crayons))
    assert.equal(target.searchParams.get('priceMax'), '2')
    assert.sameMembers(
      [...target.searchParams.entries()]
        .filter(([key]) => key.startsWith('originZones'))
        .map(([, value]) => value),
      ['france', 'europe']
    )
    // Filtres et tri déjà dans l'URL : conservés. Le drapeau, lui, disparaît.
    assert.equal(target.searchParams.get('sort'), 'price_asc')
    assert.equal(target.searchParams.get('newOnly'), 'true')
    assert.isFalse(target.searchParams.has('interpret'))
    // Rien n'est cherché ni journalisé avant la redirection.
    assert.lengthOf(handle.engine.requests, 0)
    assert.lengthOf(await db.from('search_events'), 0)
  })

  test('après redirection : filtres appliqués, pastilles libellées, moteur filtré', async ({
    client,
    assert,
  }) => {
    const crayons = await categoryId('crayon')
    fake.interpreter.response = rawInterpretation({
      term: 'crayon',
      categoryId: crayons,
      priceMax: 2,
      originZones: ['france', 'europe'],
    })

    const response = await client
      .get('/fr/products')
      .qs({ search: PHRASE, interpret: '1' })
      .withInertia()

    response.assertStatus(200)
    const { filters, searchChips } = response.inertiaProps
    assert.equal(filters.search, 'crayon')
    assert.equal(filters.categoryId, crayons)
    assert.equal(filters.priceMax, 2)
    assert.deepEqual(filters.originZones, ['france', 'europe'])
    assert.deepEqual(
      searchChips.map((chip: { kind: string }) => chip.kind),
      ['category', 'priceMax', 'originZone', 'originZone']
    )
    assert.isString(searchChips[0].label)
    assert.equal(searchChips[1].amount, 2)

    const request = handle.engine.requests.find((candidate) => candidate.perPage === 12)!
    assert.equal(request.query, 'crayon')
    assert.equal(request.filter.categoryId, crayons)
    assert.equal(request.filter.priceMax, 2)
    assert.deepEqual(request.filter.originZones, ['france', 'europe'])
    // Seule la recherche aboutie est journalisée, avec le terme résiduel.
    const events = await db.from('search_events')
    assert.lengthOf(events, 1)
    assert.equal(events[0].query, 'crayon')
  })

  test('sans `interpret` (frappe en direct), le modèle n’est jamais appelé', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/fr/products').qs({ search: PHRASE }).withInertia()

    response.assertStatus(200)
    assert.equal(response.inertiaProps.filters.search, PHRASE)
    assert.lengthOf(fake.interpreter.calls, 0)
  })

  test('une valeur de `interpret` autre que 1 est ignorée', async ({ client, assert }) => {
    const response = await client
      .get('/fr/products')
      .qs({ search: PHRASE, interpret: 'true' })
      .redirects(0)

    response.assertStatus(200)
    assert.lengthOf(fake.interpreter.calls, 0)
  })

  test('requête courte ou fonction coupée : redirection vers la recherche simple', async ({
    client,
    assert,
  }) => {
    const short = await client
      .get('/fr/products')
      .qs({ search: 'crayon bleu', interpret: '1' })
      .redirects(0)
    short.assertStatus(302)
    assert.equal(location(short).search, '?search=crayon%20bleu')

    aiConfig.search.enabled = false
    const disabled = await client
      .get('/fr/products')
      .qs({ search: PHRASE, interpret: '1' })
      .redirects(0)
    disabled.assertStatus(302)
    assert.equal(location(disabled).searchParams.get('search'), PHRASE)
    assert.isFalse(location(disabled).searchParams.has('interpret'))
    assert.lengthOf(fake.interpreter.calls, 0)
  })

  test('fournisseur en panne : la recherche simple est servie', async ({ client, assert }) => {
    fake.interpreter.response = new Error('provider down')

    const response = await client
      .get('/fr/products')
      .qs({ search: PHRASE, interpret: '1' })
      .withInertia()

    response.assertStatus(200)
    assert.equal(response.inertiaProps.filters.search, PHRASE)
    assert.deepEqual(response.inertiaProps.searchChips, [])
  })

  test('la barre sait si l’interprétation est disponible (prop partagée)', async ({
    client,
    assert,
  }) => {
    const enabled = await client.get('/fr/products').withInertia()
    assert.isTrue(enabled.inertiaProps.searchInterpretation)

    aiConfig.search.enabled = false
    const disabled = await client.get('/fr/products').withInertia()
    assert.isFalse(disabled.inertiaProps.searchInterpretation)
  })
})
