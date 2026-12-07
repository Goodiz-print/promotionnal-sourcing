import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import RefreshPopularSearchesJob from '#jobs/refresh_popular_searches_job'
import { UserFactory } from '#database/factories/user_factory'
import SearchSuggestionService from '#services/search_suggestion_service'
import { SEARCH_PREVIEW_LIMIT } from '#start/limiter'
import {
  POPULAR_SEARCHES_KEPT,
  POPULAR_SEARCH_MIN_SESSIONS,
  SEARCH_SUGGESTION_LIMIT,
} from '#shared/types/search_suggestion'
import { useDatabase } from '#tests/utils/setup'

interface EventRow {
  query: string | null
  locale?: string
  source?: string
  resultsCount?: number
  userId?: number | null
  sessionKey?: string | null
  createdAt?: DateTime
}

/** Écrit des lignes du journal des recherches, telles que `SearchEventStore` les produit. */
async function logSearches(rows: EventRow[]) {
  await db.table('search_events').multiInsert(
    rows.map((row) => ({
      source: row.source ?? 'catalogue',
      query: row.query,
      filters: '{}',
      mode: 'keyword',
      results_count: row.resultsCount ?? 3,
      zero_results: (row.resultsCount ?? 3) === 0,
      user_id: row.userId ?? null,
      session_key: row.sessionKey ?? null,
      locale: row.locale ?? 'fr',
      created_at: (row.createdAt ?? DateTime.now()).toJSDate(),
    }))
  )
}

/** Le même terme cherché par `count` sessions distinctes. */
const sessions = (query: string, count: number, overrides: Partial<EventRow> = {}): EventRow[] =>
  Array.from({ length: count }, (_, index) => ({
    query,
    sessionKey: `${query}-${overrides.locale ?? 'fr'}-${index}`,
    ...overrides,
  }))

const service = () => app.container.make(SearchSuggestionService)

/**
 * Suggestions de la barre de recherche vide (lot 2) : recherches récentes de
 * l'utilisateur et recherches populaires agrégées chaque nuit.
 */
test.group('Recherche — suggestions (service)', (group) => {
  useDatabase(group)

  test('recent : derniers termes distincts de l’utilisateur, le plus récent d’abord', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()
    const now = DateTime.now()
    await logSearches([
      { query: 'mug', userId: user.id, createdAt: now.minus({ hours: 5 }) },
      { query: 'gourde inox', userId: user.id, createdAt: now.minus({ hours: 3 }) },
      // Terme rejoué : il remonte en tête, sans doublon.
      { query: 'mug', userId: user.id, createdAt: now.minus({ hours: 1 }) },
      // Navigation par filtres, autre écran, autre utilisateur, anonyme : ignorés.
      { query: null, userId: user.id },
      { query: 'imprimerie durand', userId: user.id, source: 'suppliers' },
      { query: 'stylo', userId: other.id },
      { query: 'carnet', sessionKey: 'anonymous' },
    ])
    const suggestions = await service()

    assert.deepEqual(await suggestions.recent(user.id), ['mug', 'gourde inox'])
    assert.deepEqual(await suggestions.recent(other.id), ['stylo'])
  })

  test('recent borne le nombre de termes', async ({ assert }) => {
    const user = await UserFactory.create()
    const now = DateTime.now()
    await logSearches(
      Array.from({ length: 8 }, (_, index) => ({
        query: `terme ${index}`,
        userId: user.id,
        createdAt: now.minus({ minutes: index }),
      }))
    )
    const suggestions = await service()

    const recent = await suggestions.recent(user.id)
    assert.lengthOf(recent, SEARCH_SUGGESTION_LIMIT)
    assert.equal(recent[0], 'terme 0')
    assert.deepEqual(await suggestions.recent(user.id, 2), ['terme 0', 'terme 1'])
  })

  test('refreshPopular garde les termes partagés par assez de sessions distinctes', async ({
    assert,
  }) => {
    await logSearches([
      ...sessions('mug', POPULAR_SEARCH_MIN_SESSIONS + 2),
      ...sessions('gourde', POPULAR_SEARCH_MIN_SESSIONS),
      // Une session de moins que le seuil : pas populaire.
      ...sessions('carnet', POPULAR_SEARCH_MIN_SESSIONS - 1),
      // La même session qui répète un terme ne compte qu'une fois.
      ...Array.from({ length: 10 }, () => ({ query: 'jean dupont', sessionKey: 'one' })),
    ])
    const suggestions = await service()

    assert.equal(await suggestions.refreshPopular(), 2)

    assert.deepEqual(await suggestions.popular('fr'), ['mug', 'gourde'])
    const rows = await db.from('popular_searches').orderBy('sessions_count', 'desc')
    assert.deepEqual(
      rows.map((row) => [row.locale, row.query, row.sessions_count]),
      [
        ['fr', 'mug', POPULAR_SEARCH_MIN_SESSIONS + 2],
        ['fr', 'gourde', POPULAR_SEARCH_MIN_SESSIONS],
      ]
    )
  })

  test('refreshPopular ignore zéro résultat, autres écrans, navigation et vieilles recherches', async ({
    assert,
  }) => {
    const enough = POPULAR_SEARCH_MIN_SESSIONS
    await logSearches([
      ...sessions('introuvable', enough, { resultsCount: 0 }),
      ...sessions('imprimerie', enough, { source: 'suppliers' }),
      ...sessions('photo', enough, { source: 'catalogue_image' }),
      ...Array.from({ length: enough }, (_, index) => ({
        query: null,
        sessionKey: `nav-${index}`,
      })),
      ...sessions('ancien', enough, { createdAt: DateTime.now().minus({ days: 31 }) }),
      // Ni session ni compte : le visiteur n'est pas dénombrable.
      ...Array.from({ length: enough }, () => ({ query: 'fantôme' })),
      ...sessions('récent', enough, { createdAt: DateTime.now().minus({ days: 29 }) }),
    ])
    const suggestions = await service()

    await suggestions.refreshPopular()

    assert.deepEqual(await suggestions.popular('fr'), ['récent'])
  })

  test('refreshPopular compte un utilisateur sans session comme un visiteur', async ({
    assert,
  }) => {
    const users = await UserFactory.createMany(POPULAR_SEARCH_MIN_SESSIONS)
    await logSearches(users.map((user) => ({ query: 'tote bag', userId: user.id })))
    const suggestions = await service()

    await suggestions.refreshPopular()

    assert.deepEqual(await suggestions.popular('fr'), ['tote bag'])
  })

  test('refreshPopular : une même personne sur plusieurs sessions ne compte qu’une fois', async ({
    assert,
  }) => {
    const [buyer, ...others] = await UserFactory.createMany(POPULAR_SEARCH_MIN_SESSIONS)
    await logSearches([
      // Un seul compte, autant de sessions que le seuil (reconnexions, autres appareils).
      ...sessions('client dupont sarl', POPULAR_SEARCH_MIN_SESSIONS, { userId: buyer.id }),
      // Le même compte et des anonymes : un visiteur de moins que le seuil.
      ...sessions('presque populaire', 3, { userId: buyer.id }),
      ...sessions('presque populaire', POPULAR_SEARCH_MIN_SESSIONS - 2),
      // Autant de comptes distincts que le seuil.
      ...[buyer, ...others].map((user, index) => ({
        query: 'gourde',
        userId: user.id,
        sessionKey: `gourde-${index}`,
      })),
    ])
    const suggestions = await service()

    await suggestions.refreshPopular()

    assert.deepEqual(await suggestions.popular('fr'), ['gourde'])
  })

  test('refreshPopular agrège par langue', async ({ assert }) => {
    const enough = POPULAR_SEARCH_MIN_SESSIONS
    await logSearches([
      ...sessions('mug', enough),
      ...sessions('mug', enough - 1, { locale: 'en' }),
      ...sessions('water bottle', enough, { locale: 'en' }),
    ])
    const suggestions = await service()

    await suggestions.refreshPopular()

    assert.deepEqual(await suggestions.popular('fr'), ['mug'])
    assert.deepEqual(await suggestions.popular('en'), ['water bottle'])
    assert.deepEqual(await suggestions.popular('de'), [])
  })

  test('refreshPopular remplace l’agrégat précédent et borne le nombre de termes par langue', async ({
    assert,
  }) => {
    const suggestions = await service()
    await logSearches(sessions('démodé', POPULAR_SEARCH_MIN_SESSIONS))
    await suggestions.refreshPopular()
    assert.deepEqual(await suggestions.popular('fr'), ['démodé'])

    await db.from('search_events').delete()
    await logSearches(
      Array.from({ length: POPULAR_SEARCHES_KEPT + 3 }, (_, index) =>
        sessions(`terme ${String(index).padStart(2, '0')}`, POPULAR_SEARCH_MIN_SESSIONS + index)
      ).flat()
    )

    assert.equal(await suggestions.refreshPopular(), POPULAR_SEARCHES_KEPT)

    const kept = await db.from('popular_searches').select('query')
    assert.lengthOf(kept, POPULAR_SEARCHES_KEPT)
    assert.notInclude(
      kept.map((row) => row.query),
      'démodé'
    )
    // Les plus partagés d'abord ; `popular` n'en montre que quelques-uns.
    const popular = await suggestions.popular('fr')
    assert.lengthOf(popular, SEARCH_SUGGESTION_LIMIT)
    assert.equal(popular[0], `terme ${POPULAR_SEARCHES_KEPT + 2}`)
  })

  test('le job planifié recalcule l’agrégat', async ({ assert }) => {
    await logSearches(sessions('mug', POPULAR_SEARCH_MIN_SESSIONS))
    const job = await app.container.make(RefreshPopularSearchesJob)

    await job.execute()

    const suggestions = await service()
    assert.deepEqual(await suggestions.popular('fr'), ['mug'])
  })
})

test.group('Recherche — suggestions (route)', (group) => {
  useDatabase(group)

  group.each.setup(async () => {
    await logSearches([
      ...sessions('mug', POPULAR_SEARCH_MIN_SESSIONS + 1),
      ...sessions('gourde', POPULAR_SEARCH_MIN_SESSIONS),
      ...sessions('water bottle', POPULAR_SEARCH_MIN_SESSIONS, { locale: 'en' }),
    ])
    const suggestions = await service()
    await suggestions.refreshPopular()
  })

  test('visiteur anonyme : recherches populaires de la langue, aucune récente', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/fr/search/suggestions')

    response.assertStatus(200)
    assert.deepEqual(response.body(), {
      authenticated: false,
      recent: [],
      popular: ['mug', 'gourde'],
    })

    const english = await client.get('/en/search/suggestions')
    assert.deepEqual(english.body().popular, ['water bottle'])
  })

  test('utilisateur connecté : ses recherches récentes, jamais celles d’un autre', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const other = await UserFactory.create()
    await logSearches([
      { query: 'carnet a5', userId: user.id },
      { query: 'secret du voisin', userId: other.id },
    ])

    const response = await client.get('/fr/search/suggestions').loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(response.body(), {
      authenticated: true,
      recent: ['carnet a5'],
      popular: ['mug', 'gourde'],
    })
  })

  test('la réponse n’expose que des termes', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await logSearches([{ query: 'carnet', userId: user.id }])

    const response = await client.get('/fr/search/suggestions').loginAs(user)

    assert.sameMembers(Object.keys(response.body()), ['authenticated', 'recent', 'popular'])
    assert.isTrue(
      [...response.body().recent, ...response.body().popular].every(
        (term: unknown) => typeof term === 'string'
      )
    )
  })

  test('langue non supportée : 404', async ({ client }) => {
    const response = await client.get('/xx/search/suggestions')
    response.assertStatus(404)
  })

  test('au-delà du débit autorisé : 429', async ({ client, assert }) => {
    const statuses = new Set<number>()
    // eslint-disable-next-line no-restricted-syntax -- requêtes séquentielles : le compteur doit s'incrémenter une à une.
    for (let attempt = 0; attempt <= SEARCH_PREVIEW_LIMIT.requests; attempt++) {
      // Comme la barre : lecture JSON (un navigateur recevrait une redirection).
      const response = await client
        .get('/fr/search/suggestions')
        .header('accept', 'application/json')
      statuses.add(response.status())
    }
    assert.deepEqual([...statuses], [200, 429])
  })
})
