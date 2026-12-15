import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { BACKGROUND_TASK_ROTATE_MS, type BackgroundTaskView } from '#shared/types/background_task'
import { backgroundTaskTranslations, makeBackgroundTask } from './support/background_tasks'

const tasks = ref<BackgroundTaskView[]>([])
const post = vi.hoisted(() => vi.fn())

vi.mock('@inertiajs/vue3', async () => {
  const m = await import('./support/inertia_mocks')
  return {
    usePage: () => m.inertiaPage(backgroundTaskTranslations),
    router: { post, reload: vi.fn() },
  }
})
vi.mock('~/client', () => ({
  urlFor: (name: string, params: { locale: string; id: number }) =>
    `/${params.locale}/${name}/${params.id}`,
}))
vi.mock('@adonisjs/inertia/vue', async () => {
  const { LinkStub } = await import('./support/inertia_mocks')
  return { Link: LinkStub }
})
// La liste est pilotée par la spec ; libellés et fermeture restent les vrais.
vi.mock('~/composables/use_background_tasks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/composables/use_background_tasks')>()),
  useBackgroundTasks: () => ({ tasks }),
}))

const { default: BackgroundTaskTicker } =
  await import('~/components/app/background_task_ticker.vue')

enableAutoUnmount(afterEach)

const shownId = (wrapper: ReturnType<typeof mount>) =>
  wrapper.find('[data-status]').attributes('data-testid')

function stubReducedMotion(reduce: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduce, media: query }))
}

describe('background_task_ticker.vue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    stubReducedMotion(false)
    post.mockReset()
    tasks.value = []
  })
  afterEach(() => vi.useRealTimers())

  it('ne rend rien sans tâche', () => {
    expect(
      mount(BackgroundTaskTicker).find('[data-testid="background-task-ticker"]').exists()
    ).toBe(false)
  })

  it('affiche la tâche en cours, son avancement et son lien', () => {
    tasks.value = [
      makeBackgroundTask({ label: { entity: 'product', supplierName: null, title: null } }),
    ]
    const wrapper = mount(BackgroundTaskTicker)
    const text = wrapper.text()
    expect(text).toContain('Rattrapage des traductions')
    expect(text).toContain('Produit')
    expect(wrapper.find('[data-testid="background-task-progress"]').text()).toMatch(/412 \/ 1\s834/)
    expect(wrapper.find('[role="progressbar"]').attributes('aria-valuenow')).toBe('22')
    expect(wrapper.find('[aria-live="polite"]').exists()).toBe(true)
    // Une seule tâche : ni compteur ni flèches.
    expect(wrapper.find('[data-testid="background-task-counter"]').exists()).toBe(false)
  })

  it('barre indéterminée quand le total est inconnu', () => {
    tasks.value = [makeBackgroundTask({ total: null, percent: null, processed: 0 })]
    const bar = mount(BackgroundTaskTicker).find('[role="progressbar"]')
    expect(bar.attributes('data-indeterminate')).toBe('true')
    expect(bar.attributes('aria-valuenow')).toBeUndefined()
    expect(bar.attributes('aria-label')).toBe('Avancement : Rattrapage des traductions')
  })

  it('tourne d’une tâche à l’autre et affiche le compteur', async () => {
    tasks.value = [makeBackgroundTask({ id: 1 }), makeBackgroundTask({ id: 2, kind: 'import' })]
    const wrapper = mount(BackgroundTaskTicker)
    expect(wrapper.find('[data-testid="background-task-counter"]').text()).toBe('1 / 2')
    expect(shownId(wrapper)).toBe('background-task-1')

    vi.advanceTimersByTime(BACKGROUND_TASK_ROTATE_MS)
    await nextTick()
    expect(shownId(wrapper)).toBe('background-task-2')
    expect(wrapper.find('[data-testid="background-task-counter"]').text()).toBe('2 / 2')

    await wrapper.find('[data-testid="background-task-previous"]').trigger('click')
    expect(shownId(wrapper)).toBe('background-task-1')
    await wrapper.find('[data-testid="background-task-next"]').trigger('click')
    expect(shownId(wrapper)).toBe('background-task-2')
  })

  it('met la rotation en pause au survol et au focus', async () => {
    tasks.value = [makeBackgroundTask({ id: 1 }), makeBackgroundTask({ id: 2 })]
    const wrapper = mount(BackgroundTaskTicker)
    const ticker = wrapper.find('[data-testid="background-task-ticker"]')

    await ticker.trigger('mouseenter')
    vi.advanceTimersByTime(BACKGROUND_TASK_ROTATE_MS * 2)
    await nextTick()
    expect(shownId(wrapper)).toBe('background-task-1')

    await ticker.trigger('mouseleave')
    await ticker.trigger('focusin')
    vi.advanceTimersByTime(BACKGROUND_TASK_ROTATE_MS)
    await nextTick()
    expect(shownId(wrapper)).toBe('background-task-1')

    await ticker.trigger('focusout')
    vi.advanceTimersByTime(BACKGROUND_TASK_ROTATE_MS)
    await nextTick()
    expect(shownId(wrapper)).toBe('background-task-2')
  })

  it('ne tourne pas si l’utilisateur préfère moins d’animations', async () => {
    stubReducedMotion(true)
    tasks.value = [makeBackgroundTask({ id: 1 }), makeBackgroundTask({ id: 2 })]
    const wrapper = mount(BackgroundTaskTicker)
    vi.advanceTimersByTime(BACKGROUND_TASK_ROTATE_MS * 3)
    await nextTick()
    expect(shownId(wrapper)).toBe('background-task-1')
  })

  it('ferme un échec par une visite Inertia qui ne relit que le bandeau', async () => {
    tasks.value = [makeBackgroundTask({ id: 7, status: 'failed', error: 'boom' })]
    const wrapper = mount(BackgroundTaskTicker)
    expect(wrapper.find('[data-testid="background-task-error"]').text()).toBe('La tâche a échoué.')
    // Le motif brut n'est pas montré : seul le message générique traduit.
    expect(wrapper.text()).not.toContain('boom')
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(false)

    await wrapper.find('[data-testid="background-task-dismiss"]').trigger('click')
    expect(post).toHaveBeenCalledExactlyOnceWith(
      '/fr/admin.background_tasks.dismiss/7',
      {},
      { preserveScroll: true, only: ['backgroundTasks'] }
    )
  })

  it('pas de bouton fermer sur une tâche en cours', () => {
    tasks.value = [makeBackgroundTask()]
    expect(
      mount(BackgroundTaskTicker).find('[data-testid="background-task-dismiss"]').exists()
    ).toBe(false)
  })
})
