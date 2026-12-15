import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { router, usePage } from '@inertiajs/vue3'
import { Transmit } from '@adonisjs/transmit-client'
import { toast } from 'vue-sonner'
import type { Data } from '@generated/data'
import { urlFor } from '~/client'
import { useI18n } from '~/i18n'
import { usePlatformPermissions } from '~/composables/use_platform_permissions'
import {
  hasActiveTask,
  mergeTaskEvent,
  taskDoneRemainingMs,
  taskSubject,
  taskTransitionToasts,
} from '#shared/helpers/background_task'
import {
  BACKGROUND_TASK_POLL_MS,
  type BackgroundTaskTransition,
  type BackgroundTaskView,
} from '#shared/types/background_task'
import { userTasksChannel, type RealtimeEvent, type TaskUpdatedEvent } from '#shared/types/realtime'

type Subscription = ReturnType<Transmit['subscription']>

/** Relit la seule prop du bandeau (rechargement partiel). Effet, pas un helper pur. */
function reloadTasks(): void {
  router.reload({ only: ['backgroundTasks'] })
}

/**
 * Abonnement au canal des tâches de l'utilisateur (`task.updated`). Un échec de
 * connexion ne casse rien : la relecture périodique et la navigation suffisent.
 */
function useTaskStream(userId: number | null, onEvent: (event: TaskUpdatedEvent) => void): void {
  let transmit: Transmit | undefined
  let subscription: Subscription | undefined

  onMounted(async () => {
    if (!userId) return
    try {
      transmit = new Transmit({ baseUrl: window.location.origin })
      subscription = transmit.subscription(userTasksChannel(userId))
      subscription.onMessage((event: RealtimeEvent) => {
        if (event.type === 'task.updated') onEvent(event)
      })
      await subscription.create()
    } catch {
      // Pas de temps réel : la relecture périodique prend le relais.
    }
  })

  onBeforeUnmount(() => {
    void subscription?.delete()
    transmit?.close()
  })
}

/** Relecture toutes les `BACKGROUND_TASK_POLL_MS` tant que `active` est vrai. */
function useTaskPolling(active: () => boolean): void {
  let timer: ReturnType<typeof setInterval> | undefined
  const stop = () => {
    clearInterval(timer)
    timer = undefined
  }
  const sync = (isActive: boolean) => {
    if (!isActive) return stop()
    timer ??= setInterval(reloadTasks, BACKGROUND_TASK_POLL_MS)
  }

  // Côté navigateur seulement : aucun minuteur pendant le rendu serveur.
  onMounted(() => watch(active, sync, { immediate: true }))
  onBeforeUnmount(stop)
}

/** Retire localement chaque réussite une fois son délai d'affichage écoulé. */
function useDoneRemoval(tasks: Ref<BackgroundTaskView[]>, remove: (id: number) => void): void {
  const timers = new Map<number, ReturnType<typeof setTimeout>>()
  const schedule = (task: BackgroundTaskView) => {
    const remaining = taskDoneRemainingMs(task, new Date())
    if (remaining === null || timers.has(task.id)) return
    timers.set(
      task.id,
      setTimeout(() => remove(task.id), remaining)
    )
  }

  onMounted(() => watch(tasks, (list) => list.forEach(schedule), { immediate: true }))
  onBeforeUnmount(() => timers.forEach((timer) => clearTimeout(timer)))
}

/** Libellés d'une tâche : son type, puis ses précisions (contenu, fournisseur, titre). */
export function useBackgroundTaskLabels() {
  const { t } = useI18n()

  const title = (task: BackgroundTaskView) => t(`admin.backgroundTasks.kinds.${task.kind}`)
  const subject = (task: BackgroundTaskView) => {
    const { entity } = task.label
    return taskSubject(task.label, entity ? t(`admin.ai.entities.${entity}`) : null)
  }

  return { title, subject }
}

/** Fermeture d'un échec : visite Inertia, seule la prop du bandeau est relue. */
export function useBackgroundTaskActions() {
  const { locale } = useI18n()

  function dismiss(task: Pick<BackgroundTaskView, 'id'>): void {
    router.post(
      urlFor('admin.background_tasks.dismiss', { locale: locale.value, id: task.id }),
      {},
      { preserveScroll: true, only: ['backgroundTasks'] }
    )
  }

  return { dismiss }
}

/** Toast de fin (réussite ou échec) pour chaque passage actif à final. */
function useTransitionToasts() {
  const { t } = useI18n()
  const { title } = useBackgroundTaskLabels()

  return (transitions: BackgroundTaskTransition[]) =>
    transitions.forEach(({ task, toast: outcome }) => {
      const message = t(`admin.backgroundTasks.toast.${outcome}`, { label: title(task) })
      if (outcome === 'succeeded') toast.success(message)
      else toast.error(message)
    })
}

/**
 * Tâches de fond de l'utilisateur pour le bandeau du back-office : prop partagée
 * `backgroundTasks`, tenue à jour par le temps réel (Transmit) et, tant qu'une
 * tâche tourne, par une relecture périodique. Toast à chaque fin de tâche ; une
 * réussite quitte le bandeau après quelques secondes.
 */
export function useBackgroundTasks() {
  const page = usePage<Data.SharedProps>()
  const { can } = usePlatformPermissions()
  const notify = useTransitionToasts()
  const tasks = ref<BackgroundTaskView[]>(page.props.backgroundTasks ?? [])
  const hidden = ref<number[]>([])
  const visible = computed(() => tasks.value.filter((task) => !hidden.value.includes(task.id)))

  function apply(next: BackgroundTaskView[]): void {
    notify(taskTransitionToasts(tasks.value, next))
    tasks.value = next
  }

  function onEvent(event: TaskUpdatedEvent): void {
    // Tâche lancée ailleurs (autre onglet) : on relit la liste.
    if (!tasks.value.some((task) => task.id === event.taskId)) return reloadTasks()
    apply(mergeTaskEvent(tasks.value, event))
  }

  watch(
    () => page.props.backgroundTasks,
    (next) => apply(next ?? [])
  )
  const userId = can('backoffice.access') ? (page.props.user?.id ?? null) : null
  useTaskStream(userId, onEvent)
  useTaskPolling(() => hasActiveTask(visible.value))
  useDoneRemoval(visible, (id) => hidden.value.push(id))

  return { tasks: visible }
}
