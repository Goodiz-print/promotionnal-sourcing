import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { enableAutoUnmount, mount } from '@vue/test-utils'

type Handler = (event: { detail: { visit: unknown } }) => void

/* Faux routeur Inertia : garde les écouteurs pour déclencher `start` / `finish` à la main. */
const handlers = new Map<string, Handler>()

vi.mock('@inertiajs/vue3', () => ({
  router: {
    on: (type: string, callback: Handler) => {
      handlers.set(type, callback)
      return () => handlers.delete(type)
    },
  },
  usePage: () => ({
    props: {
      locale: 'fr',
      supportedLocales: ['fr'],
      translations: { 'common.nav.loading': 'Chargement de la page…' },
    },
  }),
}))

const { NAVIGATION_LOADING_DELAY_MS, useNavigationLoading } =
  await import('~/composables/use_navigation_loading')
const { default: AppNavigationVeil } = await import('~/components/app/app_navigation_veil.vue')

function pageVisit(id: string, url = '/fr/rfqs', overrides: Record<string, unknown> = {}) {
  return {
    id,
    url: new URL(url, 'http://localhost'),
    method: 'get',
    only: [],
    except: [],
    async: false,
    prefetch: false,
    showProgress: true,
    ...overrides,
  }
}

function emit(type: 'start' | 'finish', visit: unknown) {
  handlers.get(type)?.({ detail: { visit } })
}

/** Lecteur de l'état partagé, monté à côté du voile (comme le menu). */
const Reader = defineComponent({
  setup() {
    const { loading, targetUrl } = useNavigationLoading()
    return () => h('p', { 'data-loading': String(loading.value) }, targetUrl.value ?? '')
  },
})

function mountVeil() {
  return mount(AppNavigationVeil, { slots: { default: () => h('main', 'Contenu') } })
}

enableAutoUnmount(afterEach)

describe('useNavigationLoading + AppNavigationVeil', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('voile le contenu et expose la cible après le délai, puis le libère à la fin', async () => {
    const veil = mountVeil()
    const reader = mount(Reader)

    const status = veil.get('[role="status"]')
    expect(status.text()).toBe('')

    emit('start', pageVisit('a', '/fr/rfqs?page=2'))
    await nextTick()
    expect(veil.find('[data-testid="navigation-loader"]').exists()).toBe(false)

    vi.advanceTimersByTime(NAVIGATION_LOADING_DELAY_MS)
    await nextTick()
    expect(veil.find('[data-testid="navigation-loader"]').exists()).toBe(true)
    expect(veil.get('[role="status"]').element).toBe(status.element)
    expect(status.text()).toBe('Chargement de la page…')
    expect(veil.get('[aria-busy="true"]').classes()).toContain('opacity-50')
    expect(reader.get('p').text()).toBe('/fr/rfqs?page=2')

    emit('finish', pageVisit('a'))
    await nextTick()
    expect(veil.find('[data-testid="navigation-loader"]').exists()).toBe(false)
    expect(veil.find('[aria-busy]').exists()).toBe(false)
    expect(status.text()).toBe('')
    expect(reader.get('p').attributes('data-loading')).toBe('false')
  })

  it("n'affiche rien quand la navigation finit avant le délai", async () => {
    const veil = mountVeil()

    emit('start', pageVisit('a'))
    vi.advanceTimersByTime(NAVIGATION_LOADING_DELAY_MS - 50)
    emit('finish', pageVisit('a'))
    vi.advanceTimersByTime(NAVIGATION_LOADING_DELAY_MS)
    await nextTick()

    expect(veil.find('[data-testid="navigation-loader"]').exists()).toBe(false)
  })

  it('ignore les rechargements partiels et les formulaires', async () => {
    const veil = mountVeil()

    emit('start', pageVisit('a', '/fr/products', { only: ['products'] }))
    emit('start', pageVisit('b', '/fr/rfqs', { method: 'post' }))
    vi.advanceTimersByTime(NAVIGATION_LOADING_DELAY_MS)
    await nextTick()

    expect(veil.find('[data-testid="navigation-loader"]').exists()).toBe(false)
  })

  it('garde le voile quand la visite interrompue se termine après le départ de la suivante', async () => {
    const veil = mountVeil()
    const reader = mount(Reader)

    emit('start', pageVisit('a', '/fr/rfqs'))
    emit('start', pageVisit('b', '/fr/orders'))
    emit('finish', pageVisit('a', '/fr/rfqs', { cancelled: true }))
    vi.advanceTimersByTime(NAVIGATION_LOADING_DELAY_MS)
    await nextTick()

    expect(veil.find('[data-testid="navigation-loader"]').exists()).toBe(true)
    expect(reader.get('p').text()).toBe('/fr/orders')
  })

  it('retire ses écouteurs et remet l’état à zéro au démontage du layout', async () => {
    const veil = mountVeil()
    emit('start', pageVisit('a'))
    vi.advanceTimersByTime(NAVIGATION_LOADING_DELAY_MS)

    veil.unmount()

    expect(handlers.size).toBe(0)
    expect(mount(Reader).get('p').attributes('data-loading')).toBe('false')
  })
})
