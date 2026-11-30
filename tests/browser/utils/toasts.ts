import type { BrowserContext, Page } from 'playwright'

/**
 * Historique des toasts vue-sonner, tenu dans la page.
 *
 * Un toast disparaît après quelques secondes (ou au changement d'URL) : une
 * assertion qui l'attend après une autre attente peut arriver trop tard. Un
 * `MutationObserver`, posé avant tout script de la page, note le texte de
 * chaque toast affiché dans `window.__e2eToasts` ; `assertToast` y cherche.
 * Évalué dans le navigateur : chaîne, le tsconfig serveur n'a pas la lib DOM.
 */
const RECORDER = `(() => {
  window.__e2eToasts = []
  const record = (node) => {
    if (!(node instanceof Element)) return
    const toasts = node.matches('[data-sonner-toast]') ? [node] : [...node.querySelectorAll('[data-sonner-toast]')]
    toasts.forEach((toast) => window.__e2eToasts.push(toast.textContent ?? ''))
  }
  new MutationObserver((mutations) => {
    mutations.forEach((mutation) => mutation.addedNodes.forEach(record))
  }).observe(document, { childList: true, subtree: true })
})()`

/** Installe l'enregistreur sur toutes les pages du contexte. */
export async function recordToasts(context: BrowserContext): Promise<void> {
  await context.addInitScript(RECORDER)
}

/** Textes des toasts affichés depuis le dernier chargement complet de la page. */
export function recordedToasts(page: Page): Promise<string[]> {
  return page.evaluate('window.__e2eToasts ?? []') as Promise<string[]>
}

/** Vrai si un des toasts contient `text` (sous-chaîne) ou vérifie `text` (regex). */
export function matchesToast(toasts: string[], text: string | RegExp): boolean {
  return toasts.some((toast) =>
    typeof text === 'string' ? toast.includes(text) : text.test(toast)
  )
}
