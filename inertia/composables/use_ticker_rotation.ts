import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { clampRotationIndex, nextRotationIndex } from '#shared/helpers/background_task'
import { BACKGROUND_TASK_ROTATE_MS } from '#shared/types/background_task'

/**
 * L'utilisateur demande moins d'animations : pas de rotation automatique.
 * Lecture de l'environnement du navigateur (effet), d'où sa place ici et non dans `shared/helpers`.
 */
function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

/**
 * Rotation d'un bandeau à plusieurs éléments : un élément à la fois, suivant
 * toutes les `BACKGROUND_TASK_ROTATE_MS`. En pause tant que le bandeau est
 * survolé (`hovered`) ou contient le focus (`focused`) ; jamais automatique si
 * l'utilisateur préfère moins d'animations. `previous` / `next` restent possibles.
 */
export function useTickerRotation(count: () => number) {
  const position = ref(0)
  const hovered = ref(false)
  const focused = ref(false)
  const index = computed(() => clampRotationIndex(position.value, count()))
  let timer: ReturnType<typeof setInterval> | undefined

  const step = (direction: 1 | -1) => {
    position.value = nextRotationIndex(index.value, count(), direction)
  }
  const tick = () => {
    if (hovered.value || focused.value || count() < 2) return
    step(1)
  }

  onMounted(() => {
    if (prefersReducedMotion()) return
    timer = setInterval(tick, BACKGROUND_TASK_ROTATE_MS)
  })
  onBeforeUnmount(() => clearInterval(timer))

  return { index, hovered, focused, previous: () => step(-1), next: () => step(1) }
}
