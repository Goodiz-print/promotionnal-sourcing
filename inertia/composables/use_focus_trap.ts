import { watch, type Ref } from 'vue'

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
]
  .map((selector) => `${selector}:not([tabindex="-1"])`)
  .join(',')

export interface FocusTrapOptions {
  /** Place le focus sur le premier élément à l'ouverture (défaut : oui). */
  focusFirst?: boolean
}

// Un élément masqué par CSS (`hidden`, `invisible`) n'est pas atteignable au
// clavier : compté, il ferait sortir Tab du piège. `checkVisibility` manque
// aux vieux navigateurs et à jsdom : l'élément est alors tenu pour visible.
function isVisible(element: HTMLElement): boolean {
  return element.checkVisibility?.({ visibilityProperty: true }) ?? true
}

/**
 * Focus d'une fenêtre modale faite main (tiroir, plein écran) : à l'ouverture,
 * le focus entre dans `container` ; Tab et Maj+Tab y tournent en boucle ; à la
 * fermeture, il revient sur l'élément qui l'avait avant (le déclencheur).
 * Le parent branche `onTab` sur `@keydown.tab` du conteneur.
 */
export function useFocusTrap(
  container: Ref<HTMLElement | null>,
  active: () => boolean,
  options: FocusTrapOptions = {}
) {
  let trigger: HTMLElement | null = null

  function focusables(): HTMLElement[] {
    const items = [...(container.value?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])]
    return items.filter(isVisible)
  }

  function enter() {
    trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (options.focusFirst !== false) focusables()[0]?.focus()
  }

  function leave() {
    if (trigger?.isConnected) trigger.focus()
    trigger = null
  }

  // `post` : le conteneur (souvent sous `v-if`) existe quand on y place le focus.
  watch(active, (open) => (open ? enter() : leave()), { flush: 'post' })

  function onTab(event: KeyboardEvent) {
    if (!active()) return
    const items = focusables()
    const edge = event.shiftKey ? items[0] : items.at(-1)
    if (items.length > 0 && document.activeElement !== edge) return
    event.preventDefault()
    ;(event.shiftKey ? items.at(-1) : items[0])?.focus()
  }

  return { onTab }
}
