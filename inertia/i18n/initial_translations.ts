import type { usePage } from '@inertiajs/vue3'
import { TRANSLATIONS_PROP, type Translations } from '#shared/types/i18n'
import { withTranslations, type PageWithProps } from '#shared/helpers/i18n_dictionary'

/**
 * Amorçage navigateur du dictionnaire (#330).
 *
 * Le HTML rendu par le SSR ne contient plus le dictionnaire : la page initiale ne
 * porte que `translationsUrl`. On le charge (URL versionnée, déjà préchargée par
 * le `<link rel="preload">` du layout, cache immuable) puis on le réinjecte dans la
 * page **avant** l'hydratation : le rendu client est alors identique au SSR, et
 * Inertia, qui voit le prop `once` présent, ne le redemande plus aux navigations.
 *
 * Ce module fait des effets (lecture du DOM, réseau) : il n'a pas sa place dans
 * `shared/helpers`, qui fournit les calculs purs (`withTranslations`).
 */

/** Sous-ensemble de `fetch` utilisé, remplaçable en test. */
export type DictionaryFetcher = (url: string) => Promise<Pick<Response, 'ok' | 'json'>>

/** Nombre d'essais avant d'hydrater sans dictionnaire (réseau coupé). */
const ATTEMPTS = 2

/** Page Inertia telle que la reçoit `createInertiaApp`. */
export type InitialPage = ReturnType<typeof usePage>

/** Page initiale sérialisée par Inertia dans `<script data-page="app">`. */
export function readInitialPage(root: ParentNode = document, id = 'app'): InitialPage | undefined {
  const script = root.querySelector(`script[data-page="${id}"][type="application/json"]`)
  return script?.textContent ? (JSON.parse(script.textContent) as InitialPage) : undefined
}

/**
 * Lecture du dictionnaire : un GET d'une ressource statique versionnée (pas une
 * mutation), d'où `fetch` et non une visite Inertia.
 */
async function fetchDictionary(url: string, fetcher: DictionaryFetcher): Promise<Translations> {
  const response = await fetcher(url)
  if (!response.ok) {
    throw new Error(`Dictionary request failed: ${url}`)
  }
  return (await response.json()) as Translations
}

/** Essais séquentiels : le second n'a lieu que si le premier a échoué. */
async function fetchWithRetry(
  url: string,
  fetcher: DictionaryFetcher,
  attempt = 1
): Promise<Translations | undefined> {
  try {
    return await fetchDictionary(url, fetcher)
  } catch {
    return attempt < ATTEMPTS ? fetchWithRetry(url, fetcher, attempt + 1) : undefined
  }
}

/**
 * Page initiale complétée par son dictionnaire. Inchangée si elle le porte déjà
 * (rendu sans SSR) ou si le chargement échoue : l'application s'hydrate quand
 * même, les clés manquantes s'affichent telles quelles.
 */
export async function withInitialTranslations<P extends PageWithProps>(
  page: P,
  fetcher: DictionaryFetcher = (url) => fetch(url)
): Promise<P> {
  const url = page.props.translationsUrl
  if (page.props[TRANSLATIONS_PROP] || typeof url !== 'string') {
    return page
  }

  const translations = await fetchWithRetry(url, fetcher)
  return translations ? withTranslations(page, translations) : page
}
