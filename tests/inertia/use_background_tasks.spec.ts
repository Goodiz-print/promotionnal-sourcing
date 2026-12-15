import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, reactive } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import {
  BACKGROUND_TASK_DONE_VISIBLE_MS,
  BACKGROUND_TASK_POLL_MS,
  type BackgroundTaskView,
} from '#shared/types/background_task'
import type { RealtimeEvent } from '#shared/types/realtime'
import { backgroundTaskTranslations, makeBackgroundTask } from './support/background_tasks'

interface PageProps {
  locale: string
  translations: Record<string, string>
  user: { id: number; platformRole: string } | undefined
  backgroundTasks: BackgroundTaskView[]
}

const page = reactive<{ props: PageProps }>({
  props: { locale: 'fr', translations: {}, user: undefined, backgroundTasks: [] },
})
const reload = vi.hoisted(() => vi.fn())
const transmit = vi.hoisted(() => ({
  channels: [] as string[],
  listener: undefined as ((event: RealtimeEvent) => void) | undefined,
}))

vi.mock('@inertiajs/vue3', () => ({ usePage: () => page, router: { reload, post: vi.fn() } }))
vi.mock('vue-sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('~/client', () => ({ urlFor: (name: string) => `/${name}` }))
vi.mock('@adonisjs/transmit-client', () => ({
  Transmit: class {
    subscription(channel: string) {
      transmit.channels.push(channel)
      return {
        onMessage: (listener: (event: RealtimeEvent) => void) => {
          transmit.listener = listener
        },
        create: async () => {},
        delete: async () => {},
      }
    }
    close() {}
  },
}))

const { toast } = await import('vue-sonner')
const { useBackgroundTasks } = await import('~/composables/use_background_tasks')

let state: ReturnType<typeof useBackgroundTasks>
const Host = defineComponent({
  setup() {
    state = useBackgroundTasks()
    return () => null
  },
})

enableAutoUnmount(afterEach)

async function mountHost(tasks: BackgroundTaskView[]) {
  page.props.backgroundTasks = tasks
  const wrapper = mount(Host)
  await flushPromises()
  return wrapper
}

function taskEvent(overrides: Partial<Extract<RealtimeEvent, { type: 'task.updated' }>>) {
  return {
    type: 'task.updated' as const,
    taskId: 1,
    status: 'running' as const,
    processed: 0,
    total: 10,
    failedCount: 0,
    ...overrides,
  }
}

describe('useBackgroundTasks', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    reload.mockReset()
    vi.mocked(toast.success).mockReset()
    vi.mocked(toast.error).mockReset()
    transmit.channels = []
    transmit.listener = undefined
    page.props.translations = backgroundTaskTranslations
    page.props.user = { id: 5, platformRole: 'admin' }
  })
  afterEach(() => vi.useRealTimers())

  it('toast de réussite quand la prop passe une tâche active à réussie', async () => {
    await mountHost([makeBackgroundTask()])
    page.props.backgroundTasks = [makeBackgroundTask({ status: 'succeeded' })]
    await nextTick()
    expect(toast.success).toHaveBeenCalledExactlyOnceWith('Rattrapage des traductions : terminé.')
    expect(state.tasks.value[0].status).toBe('succeeded')
  })

  it('pas de toast pour une tâche découverte déjà finie', async () => {
    await mountHost([])
    page.props.backgroundTasks = [makeBackgroundTask({ status: 'failed' })]
    await nextTick()
    expect(toast.error).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('fusionne les événements temps réel et notifie un échec', async () => {
    await mountHost([makeBackgroundTask({ total: null, processed: 0, percent: null })])
    expect(transmit.channels).toEqual(['tasks/users/5'])

    transmit.listener?.(taskEvent({ processed: 5, total: 10 }))
    expect(state.tasks.value[0]).toMatchObject({ processed: 5, total: 10, percent: 50 })

    transmit.listener?.(taskEvent({ status: 'failed', processed: 5 }))
    expect(toast.error).toHaveBeenCalledExactlyOnceWith('Rattrapage des traductions : échec.')
  })

  it('relit la liste quand un événement concerne une tâche inconnue', async () => {
    await mountHost([])
    transmit.listener?.(taskEvent({ taskId: 42 }))
    expect(reload).toHaveBeenCalledExactlyOnceWith({ only: ['backgroundTasks'] })
  })

  it('ne s’abonne pas hors de l’équipe du back-office', async () => {
    page.props.user = { id: 5, platformRole: 'none' }
    await mountHost([])
    expect(transmit.channels).toEqual([])
  })

  it('relit la prop périodiquement tant qu’une tâche est active, puis s’arrête', async () => {
    const wrapper = await mountHost([makeBackgroundTask()])
    vi.advanceTimersByTime(BACKGROUND_TASK_POLL_MS)
    expect(reload).toHaveBeenCalledExactlyOnceWith({ only: ['backgroundTasks'] })

    page.props.backgroundTasks = [makeBackgroundTask({ status: 'failed' })]
    await nextTick()
    vi.advanceTimersByTime(BACKGROUND_TASK_POLL_MS * 3)
    expect(reload).toHaveBeenCalledTimes(1)

    page.props.backgroundTasks = [makeBackgroundTask({ id: 2 })]
    await nextTick()
    wrapper.unmount()
    vi.advanceTimersByTime(BACKGROUND_TASK_POLL_MS * 3)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('ne relit rien sans tâche active', async () => {
    await mountHost([makeBackgroundTask({ status: 'failed' })])
    vi.advanceTimersByTime(BACKGROUND_TASK_POLL_MS * 3)
    expect(reload).not.toHaveBeenCalled()
  })

  it('retire une réussite du bandeau après son délai d’affichage', async () => {
    await mountHost([
      makeBackgroundTask({ id: 1 }),
      makeBackgroundTask({ id: 2, status: 'failed' }),
    ])
    transmit.listener?.(taskEvent({ status: 'succeeded', processed: 10 }))
    await nextTick()
    expect(state.tasks.value.map((task) => task.id)).toEqual([1, 2])

    vi.advanceTimersByTime(BACKGROUND_TASK_DONE_VISIBLE_MS)
    expect(state.tasks.value.map((task) => task.id)).toEqual([2])

    // Une relecture qui la renvoie encore ne la fait pas réapparaître.
    page.props.backgroundTasks = [
      makeBackgroundTask({ id: 1, status: 'succeeded' }),
      makeBackgroundTask({ id: 2, status: 'failed' }),
    ]
    await nextTick()
    expect(state.tasks.value.map((task) => task.id)).toEqual([2])
  })
})
