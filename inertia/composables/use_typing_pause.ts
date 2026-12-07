import { onBeforeUnmount } from 'vue'

/**
 * Pause de frappe : `schedule()` relance le compte à rebours, `run` n'est appelé
 * qu'une fois la personne arrêtée de taper. `pending()` dit si une frappe attend
 * encore d'être traitée ; `cancel()` l'abandonne (validation immédiate).
 */
export function useTypingPause(run: () => void, delayMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined

  function cancel() {
    clearTimeout(timer)
    timer = undefined
  }

  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      run()
    }, delayMs)
  }

  onBeforeUnmount(cancel)

  return { schedule, cancel, pending: () => timer !== undefined }
}
