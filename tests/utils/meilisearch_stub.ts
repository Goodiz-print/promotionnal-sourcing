/**
 * Pilote Meilisearch (#112), sans serveur : `fetch` est remplacé par un double
 * qui enregistre les requêtes et répond comme le ferait Meilisearch (index
 * absent → 404 `index_not_found`, écritures → tâche, tâche → `succeeded`).
 */
export interface RecordedMeilisearchCall {
  method: string
  path: string
  body: unknown
}

export function stubMeilisearch(
  options: {
    existing?: string[]
    failTasks?: boolean
    /** Statut de `GET /health` ; l'absence de réponse est simulée par `unreachable`. */
    health?: string
    unreachable?: boolean
    /** Identifiants que contient l'index (`GET /indexes/:uid/documents`). */
    documentIds?: number[]
    /** Embedders déjà configurés sur l'index (`GET …/settings/embedders`). */
    embedders?: Record<string, unknown>
  } = {}
) {
  const calls: RecordedMeilisearchCall[] = []
  const indexes = new Set(options.existing ?? [])
  let taskUid = 0

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    })

  const original = globalThis.fetch
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(
      typeof input === 'string' ? input : ((input as Request).url ?? String(input))
    )
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = url.pathname
    const raw = init?.body
    calls.push({ method, path, body: typeof raw === 'string' ? JSON.parse(raw) : raw })

    if (options.unreachable) throw new TypeError('fetch failed')
    if (method === 'GET' && path === '/health')
      return json(200, { status: options.health ?? 'available' })

    if (method === 'GET' && path === '/tasks') {
      return json(200, {
        results: [
          {
            uid: 9,
            indexUid: 'x',
            status: 'failed',
            type: 'documentAdditionOrUpdate',
            enqueuedAt: '2026-11-06T10:00:00.000Z',
            finishedAt: '2026-11-06T10:00:01.000Z',
            error: { message: 'boom', code: 'internal', type: 'internal', link: '' },
          },
        ],
        total: 1,
        limit: 10,
        from: 9,
        next: null,
      })
    }

    if (method === 'GET' && path.endsWith('/settings/embedders')) {
      return json(200, options.embedders ?? {})
    }

    const stats = path.match(/^\/indexes\/([^/]+)\/stats$/)
    if (method === 'GET' && stats) {
      return indexes.has(stats[1])
        ? json(200, { numberOfDocuments: 3, isIndexing: true, fieldDistribution: {} })
        : json(404, { message: 'not found', code: 'index_not_found', type: 'invalid_request' })
    }

    const documents = path.match(/^\/indexes\/([^/]+)\/documents$/)
    if (method === 'GET' && documents) {
      if (!indexes.has(documents[1])) {
        return json(404, { message: 'not found', code: 'index_not_found', type: 'invalid_request' })
      }
      const offset = Number(url.searchParams.get('offset') ?? 0)
      const limit = Number(url.searchParams.get('limit') ?? 20)
      const ids = options.documentIds ?? []
      return json(200, {
        results: ids.slice(offset, offset + limit).map((id) => ({ id })),
        offset,
        limit,
        total: ids.length,
      })
    }

    const task = path.match(/^\/tasks\/(\d+)$/)
    if (method === 'GET' && task) {
      return json(200, {
        uid: Number(task[1]),
        status: options.failTasks ? 'failed' : 'succeeded',
        error: options.failTasks ? { message: 'boom' } : null,
        type: 'documentAdditionOrUpdate',
      })
    }

    if (method === 'POST' && path.endsWith('/search')) {
      return json(200, {
        hits: [
          { id: 7, _rankingScore: 0.9 },
          { id: 3, _rankingScore: 0.4 },
        ],
        page: 1,
        hitsPerPage: 12,
        totalHits: 2,
        totalPages: 1,
        processingTimeMs: 1,
        query: 'x',
        facetDistribution: { 'attributes.color': { '3': 2, '7': 5 } },
      })
    }

    const index = path.match(/^\/indexes\/([^/]+)$/)
    if (method === 'GET' && index) {
      return indexes.has(index[1])
        ? json(200, { uid: index[1], primaryKey: 'id' })
        : json(404, { message: 'not found', code: 'index_not_found', type: 'invalid_request' })
    }

    if (method === 'POST' && path === '/indexes') {
      indexes.add((calls[calls.length - 1].body as { uid: string }).uid)
    }
    if (method === 'DELETE' && index) indexes.delete(index[1])

    taskUid += 1
    return json(202, {
      taskUid,
      indexUid: 'x',
      status: 'enqueued',
      type: 'x',
      enqueuedAt: new Date().toISOString(),
    })
  }) as typeof fetch

  return { calls, restore: () => (globalThis.fetch = original) }
}
