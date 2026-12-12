import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import limiter from '@adonisjs/limiter/services/main'
import { AttributeFactory } from '#database/factories/attribute_factory'
import { UserFactory } from '#database/factories/user_factory'
import aiConfig from '#config/ai'
import Attribute from '#models/attribute'
import Category from '#models/category'
import Certification from '#models/certification'
import SearchInterpretationService from '#services/search/search_interpretation_service'
import SearchReferenceService from '#services/search/search_reference_service'
import { EMPTY_CATALOGUE_FILTERS } from '#shared/helpers/catalogue_filters'
import type { ProductDirectoryFilters } from '#shared/types/product'
import { SEARCH_INTERPRETATION_RATE } from '#shared/types/search_interpretation'
import { installFakeEngine, type FakeEngineHandle } from '#tests/utils/fake_search_engine'
import { rawInterpretation, useFakeInterpreter } from '#tests/utils/fake_search_query_interpreter'
import { useDatabase } from '#tests/utils/setup'
import { CATALOGUE_PER_PAGE } from '#shared/types/product'

const PHRASE = 'crayon moins de 2 € fabriqué en Europe'
const VISITOR = 'search_interpretation_ip_test'
const VAGUE_PHRASE = 'cadeau pour un salon écolo'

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
        attributeFlagIds: [],
        certificationIds: [certification.id],
        supplierIds: [],
      },
      'fr'
    )

    assert.deepEqual(labels.categories, { [category.id]: category.label })
    assert.deepEqual(Object.keys(labels.certifications), [String(certification.id)])
    assert.deepEqual(labels.attributeValues, {})
    assert.deepEqual(labels.attributeFlags, {})
  })

  test('labels nomme les attributs oui / non cochés, dans la langue demandée sinon la source', async ({
    assert,
  }) => {
    const reference = await app.container.make(SearchReferenceService)
    const flag = await AttributeFactory.apply('boolean').create()
    await flag.related('translations').create({ locale: 'fr', name: 'Rechargeable', isAuto: false })
    const unnamed = await AttributeFactory.apply('boolean').create()
    const filters = { ...EMPTY_CATALOGUE_FILTERS, attributeFlagIds: [flag.id, unnamed.id, 999_999] }

    const french = await reference.labels(filters, 'fr')
    const english = await reference.labels(filters, 'en')

    // Attribut sans nom ou inconnu : pas de libellé (la pastille garde son repli).
    assert.deepEqual(french.attributeFlags, { [flag.id]: 'Rechargeable' })
    assert.deepEqual(english.attributeFlags, { [flag.id]: 'Rechargeable' })
  })

  test('chips : un oui / non et un prix minimum ont leur pastille', async ({ assert }) => {
    const reference = await app.container.make(SearchReferenceService)
    const flag = await AttributeFactory.apply('boolean').create()
    await flag.related('translations').create({ locale: 'fr', name: 'Rechargeable', isAuto: false })

    const chips = await reference.chips(
      { ...EMPTY_CATALOGUE_FILTERS, priceFrom: 1.5, attributeFlagIds: [flag.id] },
      'fr'
    )

    assert.deepEqual(
      chips.map((chip) => [chip.kind, chip.param, chip.label, chip.amount, chip.value]),
      [
        ['priceFrom', 'priceFrom', null, 1.5, null],
        ['attributeFlag', 'attributeFlagIds', 'Rechargeable', null, String(flag.id)],
      ]
    )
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
    return interpretation.interpret(query, locale, VISITOR)
  }

  async function apply(filters: ProductDirectoryFilters) {
    const interpretation = await service()
    return interpretation.apply(filters, 'fr', VISITOR)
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
      suggestedTerms: [],
      filters: {
        categoryId: crayons,
        priceMax: 2,
        moqMax: null,
        leadTimeMax: null,
        originZones: ['france', 'europe'],
        attributeValueIds: [],
        certificationIds: [],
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

    assert.isNull(await interpretation.interpret(PHRASE, 'fr', VISITOR))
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

    assert.isNull(await interpretation.interpret('crayon bleu', 'fr', VISITOR))
    assert.isNull(await interpretation.interpret('  ', 'fr', VISITOR))
    assert.isNull(await interpretation.interpret(null, 'fr', VISITOR))
    assert.lengthOf(fake.interpreter.calls, 0)
  })

  test('la même requête n’appelle le modèle qu’une fois (cache par requête et langue)', async ({
    assert,
  }) => {
    fake.interpreter.response = rawInterpretation({ term: 'crayon', priceMax: 2 })
    const interpretation = await service()

    const first = await interpretation.interpret(PHRASE, 'fr', VISITOR)
    const again = await interpretation.interpret(`  ${PHRASE.toUpperCase()} `, 'fr', VISITOR)
    assert.deepEqual(again, first)
    assert.lengthOf(fake.interpreter.calls, 1)
    assert.lengthOf(await aiCalls(), 1)

    // Autre langue : autre référentiel, autre appel.
    await interpretation.interpret(PHRASE, 'en', VISITOR)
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

    assert.isNull(await interpretation.interpret(PHRASE, 'fr', VISITOR))

    const [logged] = await aiCalls()
    assert.equal(logged.status, 'failed')
    assert.equal(logged.error, 'provider down')
    assert.equal(fake.cache.size, 0)

    // Le fournisseur revient : la requête est retentée.
    fake.interpreter.response = rawInterpretation({ term: 'crayon', priceMax: 2 })
    const retried = await interpretation.interpret(PHRASE, 'fr', VISITOR)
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

  test('débit du visiteur dépassé : plus d’appel au modèle, la recherche simple est servie', async ({
    assert,
  }) => {
    fake.interpreter.response = rawInterpretation({ term: 'crayon', priceMax: 2 })
    const interpretation = await service()
    const phrase = (index: number) => `crayon pas cher numéro ${index}`

    // Phrases toutes différentes : le cache ne protège pas, la limite si.
    const allowed = await Promise.all(
      Array.from({ length: SEARCH_INTERPRETATION_RATE.requests }, (_, index) =>
        interpretation.interpret(phrase(index), 'fr', VISITOR)
      )
    )
    assert.isTrue(allowed.every((result) => result !== null))

    assert.isNull(await interpretation.interpret(phrase(99), 'fr', VISITOR))
    assert.lengthOf(fake.interpreter.calls, SEARCH_INTERPRETATION_RATE.requests)
    assert.lengthOf(await aiCalls(), SEARCH_INTERPRETATION_RATE.requests)

    // Une phrase déjà en cache reste servie, et un autre visiteur n'est pas pénalisé.
    assert.isNotNull(await interpretation.interpret(phrase(0), 'fr', VISITOR))
    assert.isNotNull(
      await interpretation.interpret(phrase(99), 'fr', 'search_interpretation_ip_other')
    )
  })

  test('limiteur en panne : pas d’appel au modèle, la recherche simple est servie', async ({
    assert,
    cleanup,
  }) => {
    const use = limiter.use
    cleanup(() => void (limiter.use = use))
    limiter.use = () => {
      throw new Error('rate_limits store unavailable')
    }
    fake.interpreter.response = rawInterpretation({ term: 'crayon', priceMax: 2 })

    assert.isNull(await interpret(PHRASE))
    assert.lengthOf(fake.interpreter.calls, 0)
  })

  test('un plafond démesuré rendu par le modèle est écarté', async ({ assert }) => {
    fake.interpreter.response = rawInterpretation({
      term: 'crayon',
      priceMax: 2,
      moqMax: 99_999_999_999,
      leadTimeMaxDays: 1e300,
    })

    const interpretation = await interpret(PHRASE)

    assert.equal(interpretation!.filters.priceMax, 2)
    assert.isNull(interpretation!.filters.moqMax)
    assert.isNull(interpretation!.filters.leadTimeMax)
  })

  test('apply ajoute les filtres extraits à ceux de l’URL', async ({ assert }) => {
    fake.interpreter.response = rawInterpretation({ term: 'crayon', priceMax: 2 })
    const filters = { ...EMPTY_CATALOGUE_FILTERS, search: PHRASE, newOnly: true }

    const applied = await apply(filters)

    assert.deepEqual(applied, { ...filters, search: 'crayon', priceMax: 2 })
  })

  test('apply : une demande vague devient les produits proposés, la phrase est gardée', async ({
    assert,
  }) => {
    fake.interpreter.response = rawInterpretation({
      ecoOnly: true,
      suggestedTerms: ['tote bag', 'gourde', 'carnet'],
    })
    const filters = { ...EMPTY_CATALOGUE_FILTERS, search: VAGUE_PHRASE }

    const applied = await apply(filters)

    assert.deepEqual(applied, {
      ...filters,
      search: 'tote bag, gourde, carnet',
      expandedFrom: VAGUE_PHRASE,
      ecoOnly: true,
    })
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

    const request = handle.engine.requests.find(
      (candidate) => candidate.perPage === CATALOGUE_PER_PAGE
    )!
    assert.equal(request.query, 'crayon')
    assert.include(request.filter.categoryIds, crayons)
    assert.equal(request.filter.priceMax, 2)
    assert.deepEqual(request.filter.originZones, ['france', 'europe'])
    // Seule la recherche aboutie est journalisée, avec le terme résiduel.
    const events = await db.from('search_events')
    assert.lengthOf(events, 1)
    assert.equal(events[0].query, 'crayon')
  })

  test('journal : la phrase tapée puis la recherche interprétée gardent chacune leurs filtres', async ({
    client,
    assert,
  }) => {
    const crayons = await categoryId('crayon')
    fake.interpreter.response = rawInterpretation({
      term: 'crayon',
      categoryId: crayons,
      priceMax: 2,
    })
    const user = await UserFactory.create()

    // Frappe en direct sur le catalogue, puis validation de la même phrase.
    await client.get('/fr/products').qs({ search: PHRASE }).loginAs(user).withInertia()
    await client
      .get('/fr/products')
      .qs({ search: PHRASE, interpret: '1' })
      .loginAs(user)
      .withInertia()

    // Filtres différents : la recherche interprétée n'écrase pas la ligne de la frappe.
    const events = await db.from('search_events').where('user_id', user.id).orderBy('id')
    assert.deepEqual(
      events.map((event) => [event.query, event.filters, event.category_id]),
      [
        [PHRASE.toLowerCase(), {}, null],
        ['crayon', { priceMax: 2 }, crayons],
      ]
    )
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

  test('route publique : au-delà du débit, la phrase n’est plus envoyée au modèle', async ({
    client,
    assert,
  }) => {
    fake.interpreter.response = rawInterpretation({ term: 'crayon', priceMax: 2 })
    const validate = (index: number) =>
      client
        .get('/fr/products')
        .qs({ search: `crayon pas cher numéro ${index}`, interpret: '1' })
        .redirects(0)

    const targets: URL[] = []
    // eslint-disable-next-line no-restricted-syntax -- requêtes séquentielles : le compteur doit s'incrémenter une à une.
    for (let index = 0; index <= SEARCH_INTERPRETATION_RATE.requests; index++) {
      const response = await validate(index)
      response.assertStatus(302)
      targets.push(location(response))
    }

    assert.lengthOf(fake.interpreter.calls, SEARCH_INTERPRETATION_RATE.requests)
    assert.equal(targets[0].searchParams.get('priceMax'), '2')
    // La dernière validation retombe sur la recherche simple, sans erreur.
    const last = targets.at(-1)!
    assert.isFalse(last.searchParams.has('priceMax'))
    assert.equal(
      last.searchParams.get('search'),
      `crayon pas cher numéro ${SEARCH_INTERPRETATION_RATE.requests}`
    )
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

  test('demande vague : redirection vers les produits proposés, la phrase d’origine dans l’URL', async ({
    client,
    assert,
  }) => {
    fake.interpreter.response = rawInterpretation({
      ecoOnly: true,
      suggestedTerms: ['tote bag', 'gourde', 'carnet'],
    })

    const response = await client
      .get('/fr/products')
      .qs({ search: VAGUE_PHRASE, interpret: '1' })
      .redirects(0)

    response.assertStatus(302)
    const target = location(response)
    assert.equal(target.searchParams.get('search'), 'tote bag, gourde, carnet')
    assert.equal(target.searchParams.get('expandedFrom'), VAGUE_PHRASE)
    assert.equal(target.searchParams.get('ecoOnly'), 'true')
    assert.isFalse(target.searchParams.has('interpret'))
  })

  test('recherche élargie : la page l’annonce, le moteur cherche les produits, le journal garde la phrase', async ({
    client,
    assert,
  }) => {
    const response = await client
      .get('/fr/products')
      .qs({ search: 'tote bag, gourde, carnet', expandedFrom: VAGUE_PHRASE, ecoOnly: 'true' })
      .withInertia()

    response.assertStatus(200)
    assert.deepEqual(response.inertiaProps.searchExpansion, {
      from: VAGUE_PHRASE,
      terms: ['tote bag', 'gourde', 'carnet'],
    })
    assert.equal(response.inertiaProps.filters.expandedFrom, VAGUE_PHRASE)
    const request = handle.engine.requests.find(
      (candidate) => candidate.perPage === CATALOGUE_PER_PAGE
    )!
    assert.equal(request.query, 'tote bag, gourde, carnet')
    // Sans appel au modèle : l'URL suffit, un rechargement ne réinterprète rien.
    assert.lengthOf(fake.interpreter.calls, 0)
    const events = await db.from('search_events')
    assert.lengthOf(events, 1)
    assert.equal(events[0].query, 'tote bag, gourde, carnet')
    // La phrase tapée est gardée à côté des filtres, sans compter comme un filtre.
    assert.deepEqual(events[0].filters, { ecoOnly: true, expandedFrom: VAGUE_PHRASE })
  })

  test('sans recherche élargie, ou sans terme : aucune annonce', async ({ client, assert }) => {
    const plain = await client.get('/fr/products').qs({ search: 'gourde' }).withInertia()
    assert.isNull(plain.inertiaProps.searchExpansion)

    const orphan = await client.get('/fr/products').qs({ expandedFrom: VAGUE_PHRASE }).withInertia()
    assert.isNull(orphan.inertiaProps.searchExpansion)
    assert.isNull(orphan.inertiaProps.filters.expandedFrom)
  })
})
