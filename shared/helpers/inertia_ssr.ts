/**
 * Rendu serveur (SSR) Inertia limité aux pages publiques (#347).
 *
 * Le SSR n'apporte du SEO et un premier affichage rapide qu'aux visiteurs
 * anonymes. Les pages derrière connexion (dashboard, admin, rfqs, quotes…)
 * n'en tirent aucun bénéfice : elles sont rendues côté client seulement, ce
 * qui épargne un rendu Vue à chaque requête de l'instance web.
 */

/** Premiers segments (dossiers de `inertia/pages/`) rendus côté serveur. */
export const SSR_PAGE_PREFIXES: readonly string[] = [
  'marketing',
  'products',
  'suppliers',
  'auth',
  'errors',
]

/** `true` si la page Inertia (ex. `products/show`) doit être pré-rendue côté serveur. */
export function shouldRenderOnServer(page: string): boolean {
  const [prefix] = page.split('/')
  return SSR_PAGE_PREFIXES.includes(prefix)
}
