import { onBeforeUnmount, onMounted, readonly, ref } from 'vue'
import { router } from '@inertiajs/vue3'
import { isPageNavigation } from '#shared/helpers/navigation_loading'
import type { NavigationVisit } from '#shared/types/navigation'

/* Délai avant d'afficher le loader : une navigation rapide n'affiche rien (pas de clignotement). */
export const NAVIGATION_LOADING_DELAY_MS = 250

/** Visite suivie : `id` distingue une visite interrompue de celle qui la remplace. */
interface TrackedVisit extends NavigationVisit {
  id: string
  url: URL
}

/* État partagé entre le layout (voile du contenu) et le menu (spinner du lien cliqué).
   Il n'est modifié que côté client (écouteurs posés au montage) : rien ne fuit en SSR. */
const loading = ref(false)
const targetUrl = ref<string | null>(null)
let currentVisitId: string | null = null
let timer: ReturnType<typeof setTimeout> | null = null

function clearTimer() {
  if (timer === null) return
  clearTimeout(timer)
  timer = null
}

function reset() {
  clearTimer()
  currentVisitId = null
  loading.value = false
  targetUrl.value = null
}

function onStart(visit: TrackedVisit) {
  if (!isPageNavigation(visit)) return
  reset()
  currentVisitId = visit.id
  timer = setTimeout(() => {
    timer = null
    targetUrl.value = `${visit.url.pathname}${visit.url.search}`
    loading.value = true
  }, NAVIGATION_LOADING_DELAY_MS)
}

/* Une visite interrompue par une nouvelle se termine après le départ de celle-ci : on l'ignore. */
function onFinish(visit: TrackedVisit) {
  if (visit.id === currentVisitId) reset()
}

/** État en lecture seule de la navigation en cours (voile du contenu, lien ciblé). */
export function useNavigationLoading() {
  return { loading: readonly(loading), targetUrl: readonly(targetUrl) }
}

/**
 * Branche le suivi sur les événements du routeur Inertia. Appelé une seule fois,
 * par le layout applicatif ; les écouteurs sont retirés à son démontage.
 */
export function useNavigationLoadingListener() {
  let offStart: VoidFunction | null = null
  let offFinish: VoidFunction | null = null

  onMounted(() => {
    offStart = router.on('start', (event) => onStart(event.detail.visit))
    offFinish = router.on('finish', (event) => onFinish(event.detail.visit))
  })

  onBeforeUnmount(() => {
    offStart?.()
    offFinish?.()
    reset()
  })
}
