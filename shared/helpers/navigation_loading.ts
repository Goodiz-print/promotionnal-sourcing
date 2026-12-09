import type { NavigationVisit } from '#shared/types/navigation'

/**
 * Une visite change de page quand c'est un GET complet, synchrone et non
 * préchargé. Les rechargements partiels (`only` / `except`, ex. filtres du
 * catalogue), les envois de formulaire (leurs boutons ont leur propre spinner)
 * et les visites qui désactivent la progression ne voilent pas la page.
 */
export function isPageNavigation(visit: NavigationVisit): boolean {
  const isPartialReload = visit.only.length > 0 || visit.except.length > 0
  const isBackground = visit.async || visit.prefetch || !visit.showProgress
  return visit.method.toLowerCase() === 'get' && !isPartialReload && !isBackground
}

/** Chemin d'une URL ou d'un href, sans query string ni ancre. */
export function pathOf(url: string): string {
  return url.split(/[?#]/)[0]
}

/** Le lien `href` est-il la cible de la navigation en cours (`targetUrl`) ? */
export function isNavigationTarget(targetUrl: string | null, href: string): boolean {
  if (targetUrl === null) return false
  return pathOf(targetUrl) === pathOf(href)
}
