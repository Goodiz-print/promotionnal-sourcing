import type { BrowserContext, Page } from 'playwright'
import type { Decorator } from '@japa/browser-client/types'
import { recordToasts } from '#tests/browser/utils/toasts'

/**
 * Les pages sont rendues côté serveur (Inertia SSR) : le formulaire est visible
 * avant que Vue ne l'ait hydraté. Un clic à ce moment déclenche la soumission
 * native du `<form>` (sans `@submit.prevent`) et recharge la même URL — d'où
 * des échecs aléatoires « pathname toujours /new ». Vue pose `__vue_app__` sur
 * l'élément racine une fois l'application montée : on l'attend.
 */
export async function waitForHydration(page: Page): Promise<void> {
  // Évalué dans le navigateur (chaîne : le tsconfig serveur n'a pas la lib DOM).
  // Page hors Inertia (erreur 403/404 rendue par Edge) : rien à hydrater.
  await page.waitForFunction(
    "(() => { const root = document.querySelector('#app'); return !root || '__vue_app__' in root })()"
  )
}

type Visit = BrowserContext['visit']

/** `visit(url)` renvoie la page ; `visit(PageModel)` une instance qui l'expose en `.page`. */
function pageOf(visited: unknown): Page {
  return (visited as { page?: Page }).page ?? (visited as Page)
}

/**
 * Décorateur `@japa/browser-client` : `visit()` rend la page une fois hydratée.
 * Les navigations Inertia suivantes (clics, `router.visit`) ne rechargent pas
 * le document, l'hydratation n'est donc à attendre qu'après `visit()` — ou
 * après un rechargement complet, via `waitForHydration`.
 */
export const hydrationDecorator: Decorator = {
  context(context) {
    // Enregistreur de toasts posé avant tout script de page (cf. toasts.ts). Le
    // décorateur est synchrone : la promesse est attendue avant chaque visite,
    // une erreur d'installation fait donc échouer le test au lieu d'être perdue.
    const recorder = recordToasts(context)
    const visit = context.visit.bind(context) as (...args: unknown[]) => Promise<unknown>
    context.visit = (async (...args: unknown[]) => {
      await recorder
      const visited = await visit(...args)
      await waitForHydration(pageOf(visited))
      return visited
    }) as Visit
  },
}
