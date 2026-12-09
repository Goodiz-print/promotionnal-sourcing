import { describe, it, expect, vi } from 'vitest'
import { readInitialPage, withInitialTranslations } from '~/i18n/initial_translations'

const URL = '/i18n/fr/0123456789abcdef'
const MESSAGES = { 'common.nav.login': 'Connexion' }

function page(props: Record<string, unknown> = { locale: 'fr', translationsUrl: URL }) {
  return { component: 'marketing/home', url: '/fr', version: '1', props } as never
}

function ok(body: unknown) {
  return Promise.resolve({ ok: true, json: () => Promise.resolve(body) })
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
  it('charge le dictionnaire à translationsUrl et le réinjecte dans la page', async () => {
    const fetcher = vi.fn(() => ok(MESSAGES))
    const result = await withInitialTranslations(page(), fetcher)

    expect(fetcher).toHaveBeenCalledWith(URL)
    expect(result.props).toEqual({ locale: 'fr', translationsUrl: URL, translations: MESSAGES })
  })

  it('ne recharge rien quand la page porte déjà le dictionnaire (rendu sans SSR)', async () => {
    const fetcher = vi.fn(() => ok({}))
    const initial = page({ locale: 'fr', translationsUrl: URL, translations: MESSAGES })

    expect(await withInitialTranslations(initial, fetcher)).toBe(initial)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('ne fait rien sans URL de dictionnaire', async () => {
    const fetcher = vi.fn(() => ok({}))
    const initial = page({ locale: 'fr' })

    expect(await withInitialTranslations(initial, fetcher)).toBe(initial)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('réessaie une fois après un échec', async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementationOnce(() => ok(MESSAGES))
    const result = await withInitialTranslations(page(), fetcher)

    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(result.props.translations).toEqual(MESSAGES)
  })

  it('hydrate sans dictionnaire si les deux essais échouent (réponse non OK)', async () => {
    const fetcher = vi.fn(() => Promise.resolve({ ok: false, json: () => Promise.resolve({}) }))
    const initial = page()

    expect(await withInitialTranslations(initial, fetcher)).toBe(initial)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
