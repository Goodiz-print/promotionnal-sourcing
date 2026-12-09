import { describe, it, expect, vi } from 'vitest'

const reloadSpy = vi.fn()
vi.mock('@inertiajs/vue3', () => ({
  router: { reload: (...args: unknown[]) => reloadSpy(...args) },
}))

const {
  readInitialPage,
  recoverMissingTranslations,
  reloadForStaleDictionary,
  withInitialTranslations,
} = await import('~/i18n/initial_translations')
const { STALE_DICTIONARY_RELOAD_KEY } = await import('#shared/types/i18n')

const URL = '/i18n/fr/0123456789abcdef'
const MESSAGES = { 'common.nav.login': 'Connexion' }

function page(props: Record<string, unknown> = { locale: 'fr', translationsUrl: URL }) {
  return { component: 'marketing/home', url: '/fr', version: '1', props }
}

function ok(body: unknown, redirected = false) {
  return Promise.resolve({ ok: true, redirected, json: () => Promise.resolve(body) })
}

/** `sessionStorage` en mémoire, ou qui lève sur toute écriture (stockage bloqué). */
function memoryStorage(blocked = false): Storage {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (blocked) throw new Error('blocked')
      values.set(key, value)
    },
  } as Storage
}

describe('readInitialPage', () => {
  it('lit la page sérialisée par Inertia dans le script data-page', () => {
    document.body.innerHTML = `<script data-page="app" type="application/json">${JSON.stringify({
      component: 'home',
      props: { locale: 'fr' },
    })}</script><div id="app"></div>`
    expect(readInitialPage(document)).toEqual({ component: 'home', props: { locale: 'fr' } })
  })

  it('renvoie undefined sans script de page', () => {
    document.body.innerHTML = '<div id="app"></div>'
    expect(readInitialPage(document)).toBeUndefined()
  })
})

describe('withInitialTranslations', () => {
  it('charge le dictionnaire à translationsUrl et le réinjecte dans la page (ready)', async () => {
    const fetcher = vi.fn(() => ok(MESSAGES))
    const result = await withInitialTranslations(page(), fetcher)

    expect(fetcher).toHaveBeenCalledWith(URL)
    expect(result.status).toBe('ready')
    expect(result.page.props).toEqual({
      locale: 'fr',
      translationsUrl: URL,
      translations: MESSAGES,
    })
  })

  it('version périmée (redirection) : dictionnaire courant, statut stale', async () => {
    const result = await withInitialTranslations(page(), () => ok(MESSAGES, true))

    expect(result.status).toBe('stale')
    expect(result.page.props.translations).toEqual(MESSAGES)
  })

  it('ne recharge rien quand la page porte déjà le dictionnaire (rendu sans SSR)', async () => {
    const fetcher = vi.fn(() => ok({}))
    const initial = page({ locale: 'fr', translationsUrl: URL, translations: MESSAGES })

    expect(await withInitialTranslations(initial, fetcher)).toEqual({
      page: initial,
      status: 'ready',
    })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('ne fait rien sans URL de dictionnaire', async () => {
    const fetcher = vi.fn(() => ok({}))
    const initial = page({ locale: 'fr' })

    const result = await withInitialTranslations(initial, fetcher)

    expect(result.page).toBe(initial)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('réessaie une fois après un échec', async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementationOnce(() => ok(MESSAGES))
    const result = await withInitialTranslations(page(), fetcher)

    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(result.page.props.translations).toEqual(MESSAGES)
  })

  it('deux échecs (réponse non OK) : page inchangée, statut missing', async () => {
    const fetcher = vi.fn(() =>
      Promise.resolve({ ok: false, redirected: false, json: () => Promise.resolve({}) })
    )
    const initial = page()

    expect(await withInitialTranslations(initial, fetcher)).toEqual({
      page: initial,
      status: 'missing',
    })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})

describe('reloadForStaleDictionary', () => {
  it('recharge le document une fois et mémorise l’URL demandée', () => {
    const storage = memoryStorage()
    const reload = vi.fn()

    expect(reloadForStaleDictionary(URL, storage, reload)).toBe(true)
    expect(reload).toHaveBeenCalledOnce()
    expect(storage.getItem(STALE_DICTIONARY_RELOAD_KEY)).toBe(URL)
  })

  it('ne boucle pas : la même URL encore périmée ne recharge plus', () => {
    const storage = memoryStorage()
    storage.setItem(STALE_DICTIONARY_RELOAD_KEY, URL)
    const reload = vi.fn()

    expect(reloadForStaleDictionary(URL, storage, reload)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('sans stockage utilisable, ne recharge pas (pas de garde contre une boucle)', () => {
    const reload = vi.fn()

    expect(reloadForStaleDictionary(URL, memoryStorage(true), reload)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('recoverMissingTranslations', () => {
  it('redemande le seul prop translations par un rechargement partiel', () => {
    recoverMissingTranslations()
    expect(reloadSpy).toHaveBeenCalledWith({ only: ['translations'] })
  })
})
